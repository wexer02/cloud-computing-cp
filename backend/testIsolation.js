const request = require('supertest');
const app = require('./index');
const { pool } = require('./db');

async function runIsolationTest() {
  console.log('--- STARTING TENANT ISOLATION INTEGRATION TEST ---');

  try {
    // 1. Verify DB Connection Role — the test is only meaningful as app_user.
    // Fail hard (not warn) if the connection can bypass RLS in any way.
    const roleRes = await pool.query(
      `SELECT current_user AS role_name,
              current_setting('is_superuser') = 'on' AS is_superuser,
              (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypassrls`
    );
    const { role_name: currentUser, is_superuser, bypassrls } = roleRes.rows[0];
    console.log(`[DB Check] Connecting as DB role: ${currentUser}`);

    if (is_superuser || bypassrls || currentUser === 'postgres' || currentUser === 'root') {
      throw new Error(
        `❌ FAIL: Connected as '${currentUser}' (superuser=${is_superuser}, bypassrls=${bypassrls}). ` +
        'The isolation test MUST run as app_user — any role that can bypass RLS makes a ' +
        'passing test meaningless. Check DATABASE_URL in docker-compose.yml/.env.'
      );
    }
    console.log(`[DB Check] Connected as restricted role '${currentUser}' — valid for RLS testing.`);

    // 2. Register Tenant A
    const tenantAEmail = `alice_${Date.now()}@acme.com`;
    const tenantARes = await request(app)
      .post('/api/auth/register')
      .send({
        company_name: 'Acme Corp (Tenant A)',
        name: 'Alice Admin',
        email: tenantAEmail,
        password: 'Password123!',
      })
      .expect(201);

    const tokenA = tenantARes.body.token;
    const tenantAId = tenantARes.body.tenant.id;
    if (tenantARes.body.user.password_hash || tenantARes.body.user.firebase_uid) {
      throw new Error('❌ FAIL: Register response leaked password_hash or firebase_uid!');
    }
    console.log(`[Tenant A] Registered successfully (Tenant ID: ${tenantAId})`);

    // 3. Register Tenant B
    const tenantBRes = await request(app)
      .post('/api/auth/register')
      .send({
        company_name: 'Globex Corp (Tenant B)',
        name: 'Bob Admin',
        email: `bob_${Date.now()}@globex.com`,
        password: 'Password123!',
      })
      .expect(201);

    const tokenB = tenantBRes.body.token;
    const tenantBId = tenantBRes.body.tenant.id;
    const bobUserId = tenantBRes.body.user.id;
    console.log(`[Tenant B] Registered successfully (Tenant ID: ${tenantBId}, Admin user ID: ${bobUserId})`);

    // 4. Tenant B creates a Project
    const projBRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        name: "Tenant B Confidential Project",
        description: "Super secret plan",
      })
      .expect(201);

    const projectBId = projBRes.body.id;
    console.log(`[Tenant B] Created Project (ID: ${projectBId})`);

    // 5. Tenant B creates a Task under Project B
    const taskBRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        project_id: projectBId,
        name: "Tenant B Secret Task",
        priority: "high",
      })
      .expect(201);

    const taskBId = taskBRes.body.id;
    console.log(`[Tenant B] Created Task (ID: ${taskBId})`);

    // 6. Tenant B creates an Invite
    const inviteBRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        email: `employee_${Date.now()}@globex.com`,
        role: 'Employee',
      })
      .expect(201);

    const inviteBId = inviteBRes.body.invite_id;
    console.log(`[Tenant B] Created Invite (ID: ${inviteBId})`);

    // --- ISOLATION ASSERTIONS ---
    console.log('\n--- EXECUTING CROSS-TENANT ATTACK TEST CASES (Tenant A -> Tenant B resources) ---');

    // Assertion 1: Tenant A attempts to fetch Tenant B's project by ID
    const getProjRes = await request(app)
      .get(`/api/projects/${projectBId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    if (getProjRes.status === 404 || getProjRes.status === 403) {
      console.log('✅ PASSED: Tenant A GET Tenant B project returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A retrieved Tenant B project! Status: ${getProjRes.status}, Body: ${JSON.stringify(getProjRes.body)}`);
    }

    // Assertion 2: Tenant A attempts to list all projects (should NOT contain Tenant B project)
    const listProjRes = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const leakedProj = listProjRes.body.find(p => p.id === projectBId);
    if (!leakedProj) {
      console.log('✅ PASSED: Tenant A project list does NOT contain Tenant B project');
    } else {
      throw new Error('❌ FAIL: Tenant A project list leaked Tenant B project!');
    }

    // Assertion 3: Tenant A attempts to update Tenant B's project
    const updateProjRes = await request(app)
      .put(`/api/projects/${projectBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Hacked Project Name' });

    if (updateProjRes.status === 404 || updateProjRes.status === 403) {
      console.log('✅ PASSED: Tenant A PUT Tenant B project returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A modified Tenant B project! Status: ${updateProjRes.status}`);
    }

    // Assertion 4: Tenant A attempts to delete Tenant B's project
    const delProjRes = await request(app)
      .delete(`/api/projects/${projectBId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    if (delProjRes.status === 404 || delProjRes.status === 403) {
      console.log('✅ PASSED: Tenant A DELETE Tenant B project returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A deleted Tenant B project! Status: ${delProjRes.status}`);
    }

    // Assertion 5: Tenant A attempts to update Tenant B's task
    const updateTaskRes = await request(app)
      .put(`/api/tasks/${taskBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'completed' });

    if (updateTaskRes.status === 404 || updateTaskRes.status === 403) {
      console.log('✅ PASSED: Tenant A PUT Tenant B task returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A modified Tenant B task! Status: ${updateTaskRes.status}`);
    }

    // Assertion 6: Tenant A attempts to list all tasks (should NOT contain Tenant B task)
    const listTaskRes = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const leakedTask = listTaskRes.body.find(t => t.id === taskBId);
    if (!leakedTask) {
      console.log('✅ PASSED: Tenant A task list does NOT contain Tenant B task');
    } else {
      throw new Error('❌ FAIL: Tenant A task list leaked Tenant B task!');
    }

    // Assertion 7: Tenant A attempts to fetch Tenant B's admin user by ID
    const getUserRes = await request(app)
      .get(`/api/users/${bobUserId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    if (getUserRes.status === 404 || getUserRes.status === 403) {
      console.log('✅ PASSED: Tenant A GET Tenant B user returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A retrieved Tenant B user! Status: ${getUserRes.status}, Body: ${JSON.stringify(getUserRes.body)}`);
    }

    // Assertion 8: Tenant A's user list does NOT contain Tenant B's users,
    // and never exposes password_hash / firebase_uid
    const listUsersRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const leakedUser = listUsersRes.body.find(u => u.id === bobUserId);
    if (!leakedUser) {
      console.log('✅ PASSED: Tenant A user list does NOT contain Tenant B user');
    } else {
      throw new Error('❌ FAIL: Tenant A user list leaked Tenant B user!');
    }
    if (listUsersRes.body.some(u => u.password_hash || u.firebase_uid)) {
      throw new Error('❌ FAIL: User list response exposed password_hash or firebase_uid!');
    }
    console.log('✅ PASSED: User list responses never expose password_hash/firebase_uid');

    // Assertion 9: Tenant A attempts to fetch Tenant B's invite by ID
    const getInviteRes = await request(app)
      .get(`/api/invites/${inviteBId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    if (getInviteRes.status === 404 || getInviteRes.status === 403) {
      console.log('✅ PASSED: Tenant A GET Tenant B invite returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A retrieved Tenant B invite! Status: ${getInviteRes.status}, Body: ${JSON.stringify(getInviteRes.body)}`);
    }

    // Assertion 10: Tenant A's invite list does NOT contain Tenant B's invites,
    // and never exposes token_hash
    const listInvitesRes = await request(app)
      .get('/api/invites')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const leakedInvite = listInvitesRes.body.find(i => i.id === inviteBId);
    if (!leakedInvite) {
      console.log('✅ PASSED: Tenant A invite list does NOT contain Tenant B invite');
    } else {
      throw new Error('❌ FAIL: Tenant A invite list leaked Tenant B invite!');
    }
    if (listInvitesRes.body.some(i => i.token_hash)) {
      throw new Error('❌ FAIL: Invite list response exposed token_hash!');
    }
    console.log('✅ PASSED: Invite list responses never expose token_hash');

    // Assertion 11: Tenant A attempts to delete Tenant B's invite
    const delInviteRes = await request(app)
      .delete(`/api/invites/${inviteBId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    if (delInviteRes.status === 404 || delInviteRes.status === 403) {
      console.log('✅ PASSED: Tenant A DELETE Tenant B invite returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A deleted Tenant B invite! Status: ${delInviteRes.status}`);
    }

    // --- TEAMS ISOLATION ASSERTIONS ---
    // Teams are a newer tenant-scoped resource; Tenant B creates one (with its
    // own admin as lead), then Tenant A tries every cross-tenant operation.
    const aliceUserId = tenantARes.body.user.id;

    const teamBRes = await request(app)
      .post('/api/teams')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        name: 'Tenant B Secret Team',
        description: 'Do not cross the streams',
        lead_id: bobUserId,
      })
      .expect(201);

    const teamBId = teamBRes.body.id;
    if (teamBRes.body.lead.id !== bobUserId || !teamBRes.body.members.some((m) => m.id === bobUserId)) {
      throw new Error('❌ FAIL: Created team is missing its lead in members/lead');
    }
    console.log(`[Tenant B] Created Team (ID: ${teamBId}) with lead as member`);

    // Assertion 12: Tenant A attempts to fetch Tenant B's team by ID
    const getTeamRes = await request(app)
      .get(`/api/teams/${teamBId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    if (getTeamRes.status === 404 || getTeamRes.status === 403) {
      console.log('✅ PASSED: Tenant A GET Tenant B team returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A retrieved Tenant B team! Status: ${getTeamRes.status}`);
    }

    // Assertion 13: Tenant A's team list does NOT contain Tenant B's team
    const listTeamsRes = await request(app)
      .get('/api/teams')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    if (!listTeamsRes.body.some((t) => t.id === teamBId)) {
      console.log('✅ PASSED: Tenant A team list does NOT contain Tenant B team');
    } else {
      throw new Error('❌ FAIL: Tenant A team list leaked Tenant B team!');
    }

    // Assertion 14: Tenant A attempts to update Tenant B's team
    const updateTeamRes = await request(app)
      .put(`/api/teams/${teamBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Hacked Team Name' });
    if (updateTeamRes.status === 404 || updateTeamRes.status === 403) {
      console.log('✅ PASSED: Tenant A PUT Tenant B team returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A modified Tenant B team! Status: ${updateTeamRes.status}`);
    }

    // Assertion 15: Tenant A attempts to delete Tenant B's team
    const delTeamRes = await request(app)
      .delete(`/api/teams/${teamBId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    if (delTeamRes.status === 404 || delTeamRes.status === 403) {
      console.log('✅ PASSED: Tenant A DELETE Tenant B team returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A deleted Tenant B team! Status: ${delTeamRes.status}`);
    }

    // Assertion 16: Tenant A attempts to add a member to Tenant B's team
    const addMemberRes = await request(app)
      .post(`/api/teams/${teamBId}/members`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ user_id: aliceUserId });
    if (addMemberRes.status === 404 || addMemberRes.status === 403) {
      console.log('✅ PASSED: Tenant A POST member to Tenant B team returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A added member to Tenant B team! Status: ${addMemberRes.status}`);
    }

    // Assertion 17: Tenant A attempts to remove a member from Tenant B's team
    const removeMemberRes = await request(app)
      .delete(`/api/teams/${teamBId}/members/${bobUserId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    if (removeMemberRes.status === 404 || removeMemberRes.status === 403) {
      console.log('✅ PASSED: Tenant A DELETE member from Tenant B team returned 404/403 (Blocked by RLS)');
    } else {
      throw new Error(`❌ FAIL: Tenant A removed member from Tenant B team! Status: ${removeMemberRes.status}`);
    }

    // Positive control: Tenant B can still read its own team (and the lead
    // round-trips as a member), so the 404s above are isolation, not breakage.
    const ownTeamRes = await request(app)
      .get(`/api/teams/${teamBId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    if (ownTeamRes.body.name === 'Tenant B Secret Team' && ownTeamRes.body.lead.id === bobUserId) {
      console.log('✅ PASSED: Tenant B can still read its own team (positive control)');
    } else {
      throw new Error('❌ FAIL: Tenant B could not read its own team after cross-tenant attacks');
    }

    // Positive control: assigning the project to the team surfaces it in the
    // composed team response with task progress — the shape the Team page renders.
    const assignProjRes = await request(app)
      .put(`/api/projects/${projectBId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ team_id: teamBId })
      .expect(200);
    if (assignProjRes.body.team_id !== teamBId) {
      throw new Error('❌ FAIL: Could not assign project to team');
    }

    const teamWithProjRes = await request(app)
      .get(`/api/teams/${teamBId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    const composedProj = teamWithProjRes.body.projects.find((p) => p.id === projectBId);
    if (!composedProj) {
      throw new Error('❌ FAIL: Assigned project missing from team composition');
    }
    // taskB was created with no status, so it defaults to 'pending': 1 total, 0 done.
    if (composedProj.tasksTotal !== 1 || composedProj.tasksDone !== 0) {
      throw new Error(
        `❌ FAIL: Team project task progress wrong: ${JSON.stringify(composedProj)}`
      );
    }
    console.log('✅ PASSED: Team composition surfaces assigned project with task progress');

    // --- AUTH FLOW SMOKE TESTS (login + invite redemption) ---
    // Regression coverage: login and invite redemption used to query
    // users/invites with no tenant context set, so RLS silently returned zero
    // rows. They now go through SECURITY DEFINER auth functions (see
    // db/init/02_auth_functions.sql).
    console.log('\n--- AUTH FLOW SMOKE TESTS (login & invite redemption) ---');

    // Smoke 1: Tenant A admin can log in with email/password.
    const loginARes = await request(app)
      .post('/api/auth/login')
      .send({ email: tenantAEmail, password: 'Password123!' })
      .expect(200);
    if (loginARes.body.token && loginARes.body.user.tenant_id === tenantAId) {
      console.log('✅ PASSED: Tenant A admin login succeeds (pre-auth lookup not blocked by RLS)');
    } else {
      throw new Error('❌ FAIL: Login succeeded but token/tenant are wrong');
    }
    if (loginARes.body.user.password_hash || loginARes.body.user.firebase_uid) {
      throw new Error('❌ FAIL: Login response exposed password_hash or firebase_uid!');
    }
    console.log('✅ PASSED: Auth responses never expose password_hash/firebase_uid');

    // Smoke 2: Wrong password is rejected.
    await request(app)
      .post('/api/auth/login')
      .send({ email: tenantAEmail, password: 'WrongPassword!' })
      .expect(401);
    console.log('✅ PASSED: Wrong-password login rejected with 401');

    // Smoke 3: Full invite redemption — admin B invites a user, the invitee
    // redeems the token, and lands in tenant B as an Employee.
    const inviteeEmail = `joiner_${Date.now()}@globex.com`;
    const inviteForRedeemRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ email: inviteeEmail, role: 'Employee' })
      .expect(201);

    const rawToken = inviteForRedeemRes.body.invite_link.split('token=')[1];
    if (!rawToken) {
      throw new Error('❌ FAIL: Invite generation did not return a redeemable link');
    }

    const acceptRes = await request(app)
      .post('/api/invites/accept')
      .send({ token: rawToken, name: 'Joiner', password: 'Password123!' })
      .expect(201);
    if (
      acceptRes.body.token &&
      acceptRes.body.user.tenant_id === tenantBId &&
      acceptRes.body.user.role === 'Employee'
    ) {
      console.log('✅ PASSED: Invite redemption succeeds end-to-end (invite lookup not blocked by RLS)');
    } else {
      throw new Error('❌ FAIL: Invite redemption produced wrong token/tenant/role');
    }

    // Smoke 4: The newly invited user can log in with their own credentials.
    const loginJoinerRes = await request(app)
      .post('/api/auth/login')
      .send({ email: inviteeEmail, password: 'Password123!' })
      .expect(200);
    if (loginJoinerRes.body.token && loginJoinerRes.body.user.role === 'Employee') {
      console.log('✅ PASSED: Invited user can log in after redemption');
    } else {
      throw new Error('❌ FAIL: Invited user login failed');
    }

    console.log('\n🎉 ALL TENANT ISOLATION TESTS PASSED PERFECTLY!');
  } catch (err) {
    console.error('\n❌ ISOLATION TEST FAILED:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  runIsolationTest();
}

module.exports = runIsolationTest;

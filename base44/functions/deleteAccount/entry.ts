import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // A running paid plan has to be ended first, or it would keep charging with no account.
    const subs = (await base44.asServiceRole.entities.Subscription.filter({ user_email: user.email }))
      .filter((s) => s.user_email === user.email);
    if (subs.some((s) => s.status === 'active')) {
      return Response.json({ success: false, error: 'You have a paid plan. Press Support to end it first, then delete your account.' });
    }
    // The rest are unfinished or ended checkouts, which still hold the person's email.
    for (const s of subs) {
      await base44.asServiceRole.entities.Subscription.delete(s.id);
    }

    // Delete the caller's own query logs using service role to bypass admin-only delete RLS
    try {
      await base44.asServiceRole.entities.QueryLog.deleteMany({ created_by_id: user.id });
    } catch (e) {
      console.error('QueryLog deletion failed:', e.message);
    }

    // Attempt to delete the user account record
    let userDeleted = false;
    try {
      await base44.asServiceRole.entities.User.delete(user.id);
      userDeleted = true;
    } catch (e) {
      console.error('User record deletion failed:', e.message);
    }

    return Response.json({
      success: true,
      userDeleted,
      message: userDeleted
        ? 'Account and data deleted successfully'
        : 'Query data deleted. Account record requires admin removal.'
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
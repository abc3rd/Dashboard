import React from 'react';
// The old platform MCP consent flow has no sovereign equivalent.
export default function OAuthConsent(){return <div className="min-h-screen flex items-center justify-center px-4">
<div className="max-w-md text-center"><div className="h-1.5 w-16 rounded bg-fuchsia-500 mx-auto mb-5"></div>
<h1 className="text-xl font-semibold mb-2">Not available</h1>
<p className="text-sm opacity-80">This consent flow belonged to the old platform and is not part of the sovereign Omega UI stack. Sign in from the app home page instead.</p>
<a href="/login" className="inline-block mt-5 rounded-lg bg-fuchsia-600 px-4 py-2 text-white">Sign in</a></div></div>;}

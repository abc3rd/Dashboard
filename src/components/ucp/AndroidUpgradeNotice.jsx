import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Shield } from 'lucide-react';

// No purchase-link or copy-link workaround: native Play eligibility, disclosure,
// attribution and reporting must be integrated before Android linkouts launch.
export default function AndroidUpgradeNotice() {
  return (
    <Card className="border-border shadow-md max-w-xl mx-auto">
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-foreground">Nothing to buy here</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          AI Router is free to use in this app, with a set number of questions each day.
          If your account already has Omega Access, sign in with it and it works here too.
        </p>
        <Link to="/" className="inline-flex min-h-11 items-center text-sm text-brand underline">Back to Ask</Link>
      </CardContent>
    </Card>
  );
}
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import DeleteAccountDialog from '@/components/ucp/DeleteAccountDialog';
import { useAuth } from '@/lib/AuthContext';

export default function AccountCard() {
  const { user, logout } = useAuth();
  return (
    <section aria-label="Your account" className="mt-10">
      <Card>
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">Your account</h2>
            <p className="text-sm text-muted-foreground break-all">Signed in as {user?.email}</p>
          </div>
          <Button variant="outline" onClick={() => logout(true)} className="min-h-[44px]">
            <LogOut className="w-4 h-4 mr-2" /> Sign out
          </Button>
        </CardContent>
      </Card>
      <DeleteAccountDialog />
    </section>
  );
}

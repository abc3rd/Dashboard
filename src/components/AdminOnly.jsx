import { Link } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import SignInRequired from '@/components/SignInRequired';

// Settings that change how AI Router works for everyone, and the notes on how it
// works inside, are for the app's admin.
export default function AdminOnly({ children }) {
  const { isAuthenticated, isAdmin } = useAuth();
  if (isAdmin) return children;
  if (!isAuthenticated) {
    return <SignInRequired title="Admin sign-in needed" description="This page is for the people who run AI Router." />;
  }
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold text-foreground">This page is for the people who run AI Router</h1>
      <Link to="/" className="inline-flex items-center min-h-[44px] font-medium text-brand hover:underline">Ask a question</Link>
    </div>
  );
}

import { Component } from 'react';
import { Button } from '@/components/ui/button';
import SupportButton from '@/components/SupportButton';

// Without this, one failed part of a page leaves the whole app blank.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Page failed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-xl font-semibold text-foreground">This page didn't load</h1>
        <p className="text-muted-foreground">Open AI Router again and it should work.</p>
        <Button onClick={() => window.location.assign('/')} className="min-h-[48px] px-6">Open AI Router again</Button>
        <SupportButton />
      </div>
    );
  }
}

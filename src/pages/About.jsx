import React from 'react';
import { Zap, Brain, Target, Users, Building2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { FREE_DAILY_LIMIT } from '@/hooks/useSubscription';

export default function About() {
  const features = [
    { icon: Zap, title: 'Picks the model for you', desc: 'Each question goes to the AI model that suits it, so you just ask.' },
    { icon: Brain, title: 'Quick or thorough', desc: 'A fast model for short questions and a smart one for bigger questions.' },
    { icon: Target, title: 'Consistent', desc: 'Clear, fixed rules decide where a question goes, not guesswork.' },
    { icon: Users, title: 'Your history stays yours', desc: 'Signed in, you can look back at the questions you asked and the answers you got.' }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="max-w-4xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-brand to-brand-dark mb-6">
            <Building2 className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-foreground mb-4">About AI Router</h1>
        </div>

        {/* Main content */}
        <div className="prose prose-lg max-w-none space-y-6 mb-10">
          <p className="text-lg text-muted-foreground leading-relaxed">
            <strong className="text-foreground">AI Router</strong> is built by Omega UI, LLC. You ask a question in
            plain words, and AI Router uses the <strong className="text-foreground">Universal Command Protocol (UCP)</strong> to
            send it to the AI model that fits it best. A quick question gets a quick, short answer. A bigger question
            gets a fuller one. You don't have to know which model to pick, and the same kind of question is always
            handled the same way.
          </p>

          <p className="text-lg text-muted-foreground leading-relaxed">
            You can ask {FREE_DAILY_LIMIT} questions a day for free without an account. If you
            <strong className="text-foreground"> sign in</strong>, AI Router also keeps a history of your questions and
            shows you how fast your answers came back and which model gave them.
          </p>

          <p className="text-lg text-muted-foreground leading-relaxed">
            AI Router is made and supported by{' '}
            <a href="https://omegaui.com" className="font-semibold text-brand hover:underline">Omega UI, LLC</a>.
            If something doesn't work, press the magenta Support button at the top of any screen.
          </p>
        </div>

        {/* Feature grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
          {features.map((feature, idx) => (
            <Card key={idx} className="border border-border bg-card/80 backdrop-blur-sm">
              <CardContent className="p-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-brand/10 flex items-center justify-center shrink-0">
                    <feature.icon className="w-5 h-5 text-brand" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-foreground mb-1">{feature.title}</h2>
                    <p className="text-sm text-muted-foreground">{feature.desc}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

      </div>
    </div>
  );
}
import React from 'react';
import { Zap, Brain, Target, Users, Building2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default function About() {
  const features = [
    { icon: Zap, title: 'Fixed answer rules', desc: 'A simple, written rule decides how each question is answered, so the same kind of question is always handled the same way.' },
    { icon: Brain, title: 'Quick or full answers', desc: 'One AI service answers every question: short questions get a quick answer, longer ones get a fuller answer.' },
    { icon: Target, title: 'Short when it can be', desc: 'Short questions get short answers, which keeps answers fast and easy to read.' },
    { icon: Users, title: 'For everyday questions', desc: 'Ask in plain words. Nothing to set up and no model to choose.' }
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

        {/* Main content - 150+ words */}
        <div className="prose prose-lg max-w-none space-y-6 mb-10">
          <p className="text-lg text-muted-foreground leading-relaxed">
            <strong className="text-foreground">AI Router</strong> is an AI routing platform built by
            Omega UI, LLC. It uses the <strong className="text-foreground">Universal Command Protocol (UCP)</strong> to
            decide how each question is answered. One AI service answers every question; the rule looks at how
            long the question is. Questions under 100 characters get a quick, short answer, and longer questions get
            a fuller answer with more detail.
          </p>

          <p className="text-lg text-muted-foreground leading-relaxed">
            The platform is designed for <strong className="text-foreground">developers, businesses, and organizations</strong> that
            rely on AI-powered question answering and want to see how each question was handled. Signed-in users can
            look back at their questions, answer type and response time. The UCP Router Packet is a portable, standardized configuration file that
            defines all routing behavior—making it easy to version, share, and deploy across environments.
          </p>

          <p className="text-lg text-muted-foreground leading-relaxed">
            AI Router is developed and maintained by <strong className="text-foreground">Omega UI, LLC</strong>.
            The project aims to make the way each question is handled transparent, portable, and predictable.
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
"use client";

import { NavBar } from '@/components/NavBar';
import { SplashHandoffProvider } from '@/lib/splash/SplashHandoffContext';
import { ProjectTransitionProvider, useProjectTransition } from '@/lib/transitions/ProjectTransitionContext';
import { ProjectTransitionOverlay } from '@/components/transitions/ProjectTransitionOverlay';

function ClientLayoutContent({ children }: { children: React.ReactNode }) {
  const { phase, slug, previewImage, origin } = useProjectTransition();

  return (
    <>
      <NavBar />
      <main className="relative">
        {children}
      </main>
      <ProjectTransitionOverlay
        phase={phase}
        slug={slug}
        previewImage={previewImage}
        origin={origin}
      />
    </>
  );
}

export function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <SplashHandoffProvider>
      <ProjectTransitionProvider>
        <ClientLayoutContent>{children}</ClientLayoutContent>
      </ProjectTransitionProvider>
    </SplashHandoffProvider>
  );
} 
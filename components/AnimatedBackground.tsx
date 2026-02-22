'use client';

export function AnimatedBackground() {
  return (
    <div className="medical-bg" aria-hidden="true">
      {/* Center purple glow */}
      <div className="center-glow" />
      
      {/* Ambient glow orbs */}
      <div className="glow-orb glow-orb-1" />
      <div className="glow-orb glow-orb-2" />
      <div className="glow-orb glow-orb-3" />
    </div>
  );
}

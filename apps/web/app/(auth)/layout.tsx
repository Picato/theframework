import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Conek AI Platform — Sign In",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        {/* Logo / Brand */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 mb-2">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">C</span>
            </div>
            <span className="text-xl font-semibold tracking-tight">Conek</span>
          </div>
          <p className="text-sm text-muted-foreground">Enterprise AI Platform</p>
        </div>
        {children}
      </div>
    </div>
  );
}

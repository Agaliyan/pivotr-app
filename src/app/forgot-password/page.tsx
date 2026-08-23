import AuthForm from "@/components/auth/AuthForm";
import AuthShell from "@/components/auth/AuthShell";

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      description="Enter your account email and Pivotr will send a secure reset link."
    >
      <AuthForm mode="forgot" />
    </AuthShell>
  );
}

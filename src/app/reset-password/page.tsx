import AuthForm from "@/components/auth/AuthForm";
import AuthShell from "@/components/auth/AuthShell";

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Choose a new password"
      description="Your new password must contain at least eight characters, one letter, and one number."
    >
      <AuthForm mode="reset" />
    </AuthShell>
  );
}

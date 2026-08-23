export type AuthFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<
    Record<"displayName" | "email" | "password" | "consent", string>
  >;
};

export const INITIAL_AUTH_STATE: AuthFormState = { status: "idle" };

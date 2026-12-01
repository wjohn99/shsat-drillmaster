import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Button } from "@/components/ui/button";
import logoIcon from "@/assets/logo-icon.png";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { claimStudentBoard, isJoinToken } from "@/lib/studentJoin";
import type { UserRole } from "@/types/auth";

function signedInBlock(role: UserRole | null): string {
  if (role === "parent") {
    return "This link is for a student. Sign out, then have the student open it.";
  }
  return "This link is for a new student. Send it to them. Opening it here does not use it up.";
}

export default function JoinBoard() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { profile, accountRole, loading, signInWithGoogle, signOut } = useAuth();
  const claimKey = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [signingIn, setSigningIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const validToken = isJoinToken(token);

  useEffect(() => {
    if (loading || !profile || accountRole !== "student" || !validToken || !token) return;
    const key = `${profile.uid}:${token}:${attempt}`;
    if (claimKey.current === key) return;
    claimKey.current = key;
    let cancelled = false;
    setBusy(true);
    setMessage(null);
    void claimStudentBoard(token)
      .then((boardId) => {
        if (!cancelled) navigate(`/workspace/${boardId}`, { replace: true });
      })
      .catch((err) => {
        if (cancelled) return;
        setMessage(err instanceof Error ? err.message : "Could not open your board. Try again.");
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountRole, attempt, loading, navigate, profile, token, validToken]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setMessage(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSigningIn(false);
    }
  };

  const alreadyHasBoard = message === "This Google account already has a board. The link was not used.";
  const canRetry = Boolean(message) && !alreadyHasBoard && !/already been used|not valid/i.test(message ?? "");

  let body: ReactNode;
  if (!validToken) {
    body = <p className="text-sm">This link is not valid.</p>;
  } else if (loading) {
    body = (
      <div className="flex justify-center py-6">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  } else if (!profile) {
    body = (
      <div className="space-y-4">
        <p className="text-sm">
          Your tutor set up your board. Sign in with Google as a student to open it.
        </p>
        <GoogleSignInButton onClick={() => void handleSignIn()} loading={signingIn} />
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
      </div>
    );
  } else if (accountRole !== "student") {
    body = (
      <div className="space-y-4">
        <p className="text-sm">{signedInBlock(accountRole)}</p>
        <Button type="button" variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    );
  } else if (busy && !message) {
    body = (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Opening your board
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <p className="text-sm">{message ?? "Could not open your board. Try again."}</p>
        {alreadyHasBoard ? (
          <Button type="button" asChild>
            <Link to={`/workspace/${profile.uid}`}>Go to your board</Link>
          </Button>
        ) : null}
        {canRetry ? (
          <Button type="button" variant="outline" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex justify-center px-4 pt-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Go to home">
          <img src={logoIcon} alt="" className="h-8 w-8 object-contain" />
          <span className="font-serif text-[15px] font-semibold tracking-tight">StepPrep</span>
        </Link>
      </div>
      <main className="flex flex-1 items-start justify-center px-4 py-10">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Join your board</CardTitle>
            <CardDescription>One link works for one new student.</CardDescription>
          </CardHeader>
          <CardContent>{body}</CardContent>
        </Card>
      </main>
    </div>
  );
}

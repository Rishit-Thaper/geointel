"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError, api, post } from "./account-api";

export type Role = "owner" | "admin" | "member";
export type Account = { id: string; name: string; email: string };
export type Enterprise = { id: string; name: string; role: Role };
export type Member = Account & { role: Role };

interface WorkspaceState {
  account: Account | null;
  enterprises: Enterprise[];
  pending: boolean;
  error: string;
  reload: () => Promise<Enterprise[]>;
  create: (name: string) => Promise<Enterprise>;
  logout: () => Promise<void>;
  registerLeaveGuard: (guard: (leave: () => void) => void) => () => void;
  deferLeave: (leave: () => void) => boolean;
}

const Context = createContext<WorkspaceState | null>(null);

export function useWorkspace() {
  const shared = useContext(Context);
  if (!shared) throw new Error("Workspace provider is missing");
  return shared;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const leaveGuard = useRef<((leave: () => void) => void) | null>(null);

  function registerLeaveGuard(guard: (leave: () => void) => void) {
    leaveGuard.current = guard;
    return () => {
      if (leaveGuard.current === guard) leaveGuard.current = null;
    };
  }

  function deferLeave(leave: () => void) {
    if (!leaveGuard.current) return false;
    leaveGuard.current(leave);
    return true;
  }

  async function reload() {
    setError("");
    try {
      const profile = await api<Account>("/auth/me");
      const list = await api<Enterprise[]>("/enterprises");
      setAccount(profile);
      setEnterprises(list);
      return list;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        setAccount(null);
        setEnterprises([]);
        return [];
      } else {
        const message =
          failure instanceof Error
            ? failure.message
            : "Unable to load your workspace";
        setError(message);
        throw failure;
      }
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    void reload().catch(() => undefined);
  }, []);

  async function create(name: string) {
    const enterprise = await api<Enterprise>("/enterprises", post({ name }));
    setEnterprises((list) => [...list, enterprise]);
    return enterprise;
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }, false);
    setAccount(null);
    setEnterprises([]);
  }

  return (
    <Context.Provider
      value={{
        account,
        enterprises,
        pending,
        error,
        reload,
        create,
        logout,
        registerLeaveGuard,
        deferLeave,
      }}
    >
      {children}
    </Context.Provider>
  );
}

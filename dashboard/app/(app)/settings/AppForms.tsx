"use client";

import { useActionState, useEffect, useRef } from "react";
import { addApp, deleteApp, type FormState, setEnabled, updateApp } from "./actions";

function Fields({ idPrefix, name, url }: { idPrefix: string; name?: string; url?: string }) {
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-name`}>Name</label>
        <input id={`${idPrefix}-name`} name="name" type="text" defaultValue={name} required maxLength={80} placeholder="Integrio PMS" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-url`}>Address</label>
        <input id={`${idPrefix}-url`} name="url" type="url" defaultValue={url} required placeholder="https://app.example.com" />
      </div>
    </>
  );
}

function Message({ state }: { state: FormState }) {
  if (state.error) return <p className="form-error" role="alert">{state.error}</p>;
  if (state.ok) return <p className="form-ok" role="status">{state.ok}</p>;
  return null;
}

export function AddAppForm() {
  const [state, action, pending] = useActionState(addApp, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action}>
      <div className="form-row">
        <Fields idPrefix="new" />
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add app"}
        </button>
      </div>
      <Message state={state} />
      <p className="faint" style={{ fontSize: 13, margin: "8px 0 0" }}>
        Parola checks <code>/api/health</code> on this address every 5 minutes.
      </p>
    </form>
  );
}

export function AppRow({ app }: { app: { id: string; name: string; url: string; enabled: boolean } }) {
  const [state, action, pending] = useActionState(updateApp, {});
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <div className="app-row">
      <form action={action}>
        <input type="hidden" name="id" value={app.id} />
        <div className="form-row">
          <Fields idPrefix={app.id} name={app.name} url={app.url} />
          <button className="btn" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
        <Message state={state} />
      </form>

      <div className="app-row-actions">
        <form action={setEnabled}>
          <input type="hidden" name="id" value={app.id} />
          <input type="hidden" name="enabled" value={String(!app.enabled)} />
          <button className="btn" type="submit">
            {app.enabled ? "Pause checks" : "Resume checks"}
          </button>
        </form>
        <button className="btn btn-danger" type="button" onClick={() => dialogRef.current?.showModal()}>
          Delete
        </button>
        {!app.enabled && <span className="faint" style={{ alignSelf: "center", fontSize: 13 }}>Paused: not being checked</span>}
      </div>

      <dialog ref={dialogRef} aria-labelledby={`del-${app.id}`}>
        <h2 id={`del-${app.id}`}>Delete {app.name}?</h2>
        <p className="muted" style={{ margin: 0 }}>
          This also deletes all of its checks and incident history. It can&apos;t be undone. To stop checking it but keep
          the history, pause it instead.
        </p>
        <form action={deleteApp} className="dialog-actions">
          <input type="hidden" name="id" value={app.id} />
          <button className="btn" type="button" onClick={() => dialogRef.current?.close()} autoFocus>
            Cancel
          </button>
          <button className="btn btn-danger-solid" type="submit">
            Delete app and history
          </button>
        </form>
      </dialog>
    </div>
  );
}

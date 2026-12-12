export const PW_ERR: Record<string, string> = {
  short: 'Use at least 10 characters.', long: 'Use at most 128 characters.', weak: 'Use at least one letter and one number.',
  mismatch: 'The two passwords do not match.', expired: 'This link has expired or was already used. Request a new one below.',
};
export function PasswordFields({ label = 'New password' }: { label?: string }) {
  return (<>
    <div><label htmlFor="password">{label}</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required />
      <div className="acc-hint">At least 10 characters, with a letter and a number.</div></div>
    <div><label htmlFor="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} maxLength={128} required /></div>
  </>);
}
export function AuthCard({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (<main className="acc-auth"><div className="card"><div><h1>{title}</h1>{sub && <p className="sub" style={{ marginTop: 6 }}>{sub}</p>}</div>{children}</div></main>);
}

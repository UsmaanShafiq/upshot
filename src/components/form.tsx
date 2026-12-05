export const formCard: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: "var(--r-lg)",
  padding: 24,
};

export const primaryButton: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 600,
  color: "#fff",
  background: "var(--navy)",
  border: 0,
  borderRadius: "var(--r-sm)",
  padding: "12px 20px",
  cursor: "pointer",
};

export const ghostButton: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 600,
  color: "var(--ink)",
  background: "var(--card)",
  border: "1px solid var(--btn-line)",
  borderRadius: "var(--r-sm)",
  padding: "12px 20px",
  cursor: "pointer",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  fontSize: 16,
  color: "var(--ink)",
  background: "var(--card)",
  border: "1px solid var(--field-line)",
  borderRadius: "var(--r-sm)",
  padding: "12px 16px",
};

export function Field({
  name,
  label,
  defaultValue,
  placeholder,
  type = "text",
  required,
  hint,
}: {
  name: string;
  label: string;
  defaultValue?: string | number;
  placeholder?: string;
  type?: string;
  required?: boolean;
  hint?: string;
}) {
  const id = `f_${name}`;
  return (
    <div>
      <label htmlFor={id} style={{ display: "block", fontSize: 15, fontWeight: 500, marginBottom: 8 }}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        style={inputStyle}
      />
      {hint && <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--muted)" }}>{hint}</p>}
    </div>
  );
}

export function TextArea({
  name,
  label,
  defaultValue,
  rows = 3,
  hint,
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  rows?: number;
  hint?: string;
}) {
  const id = `f_${name}`;
  return (
    <div>
      <label htmlFor={id} style={{ display: "block", fontSize: 15, fontWeight: 500, marginBottom: 8 }}>
        {label}
      </label>
      {hint && <p style={{ margin: "0 0 8px", fontSize: 14, color: "var(--muted)" }}>{hint}</p>}
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={defaultValue ?? ""}
        style={{ ...inputStyle, lineHeight: 1.55, resize: "vertical" }}
      />
    </div>
  );
}

export function Select({
  name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
}) {
  const id = `f_${name}`;
  return (
    <div>
      <label htmlFor={id} style={{ display: "block", fontSize: 15, fontWeight: 500, marginBottom: 8 }}>
        {label}
      </label>
      <select id={id} name={name} defaultValue={defaultValue} style={inputStyle}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function FileField({ name, label, accept, hint }: { name: string; label: string; accept?: string; hint?: string }) {
  const id = `f_${name}`;
  return (
    <div>
      <label htmlFor={id} style={{ display: "block", fontSize: 15, fontWeight: 500, marginBottom: 8 }}>
        {label}
      </label>
      <input id={id} name={name} type="file" accept={accept} required style={{ ...inputStyle, padding: "8px 12px", fontSize: 15 }} />
      {hint && <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--muted)" }}>{hint}</p>}
    </div>
  );
}

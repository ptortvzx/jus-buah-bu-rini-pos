function BaseIcon({ size = 18, className = '', children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function BrandMarkIcon({ size = 20, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M8 7h8l-1.2 12a2 2 0 0 1-2 1.8h-1.6a2 2 0 0 1-2-1.8L8 7Z" />
      <path d="M6.5 7h11" />
      <path d="M13 7l2-4" />
      <path d="M9 12.5c1.5-1 4.5-1 6 0" />
    </BaseIcon>
  );
}

export function RegisterIcon(props) {
  return (
    <BaseIcon {...props}>
      <rect x="3" y="4" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
      <path d="M7 14h3" />
      <path d="M14 14h3" />
      <path d="M8 20h8" />
    </BaseIcon>
  );
}

export function HistoryIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M5 4h14v16l-3-2-4 2-4-2-3 2V4Z" />
      <path d="M9 9h6" />
      <path d="M9 13h4" />
    </BaseIcon>
  );
}

export function BoxIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
      <path d="M4 7.5 12 12l8-4.5" />
      <path d="M12 12v9" />
    </BaseIcon>
  );
}

export function UsersIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 19a6 6 0 0 1 12 0" />
      <path d="M16 11a3 3 0 1 0 0-6" />
      <path d="M18.5 14a4.5 4.5 0 0 1 2.5 4" />
    </BaseIcon>
  );
}

export function LogOutIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
      <path d="m15 16 4-4-4-4" />
      <path d="M19 12H9" />
    </BaseIcon>
  );
}

export function AlertCircleIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <path d="M12 16h.01" />
    </BaseIcon>
  );
}

export function EyeIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </BaseIcon>
  );
}

export function EyeOffIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2.75 2.75 0 0 0 3.8 3.8" />
      <path d="M9.8 5.7A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.2 4.1" />
      <path d="M6.4 7.7A16.5 16.5 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.5 0 2.9-.3 4.2-.9" />
    </BaseIcon>
  );
}

export function InfoIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </BaseIcon>
  );
}

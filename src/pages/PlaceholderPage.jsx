export default function PlaceholderPage({
  title,
  accessLabel,
  description,
  route,
}) {
  return (
    <section className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-light leading-tight tracking-[-0.26px] text-text-primary">
            {title}
          </h1>
          <p className="mt-1.5 text-[15px] text-text-muted-soft">
            {description}
          </p>
        </div>
        <span className="rounded-pill bg-pill-tag-bg px-3 py-1 text-[12px] font-medium text-pill-tag-text">
          {accessLabel}
        </span>
      </div>

      <div className="rounded-card border border-border-hairline bg-canvas p-8 shadow-elevation-1">
        <p className="text-[15px] font-medium text-text-primary">
          Kerangka halaman siap digunakan
        </p>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-text-muted">
          Route <code className="rounded bg-canvas-soft px-1.5 py-0.5 font-mono text-[13px] text-text-secondary">{route}</code>{' '}
          berada di tahap 1 (layout dasar dan navigasi). Fitur bisnis pada halaman
          ini akan dibangun pada tahap berikutnya sesuai urutan MVP.
        </p>
      </div>
    </section>
  );
}

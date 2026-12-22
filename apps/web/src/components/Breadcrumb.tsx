import Link from 'next/link';

export type BreadcrumbItem = {
  href?: string;
  label: string;
};

/**
 * Caminho da tela atual. O último item é a página aberta e não vira link.
 */
export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Caminho da página">
      <ol className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.16em]">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-2">
              {index > 0 ? (
                <span aria-hidden="true" className="text-mute">
                  /
                </span>
              ) : null}
              {current || !item.href ? (
                <span aria-current={current ? 'page' : undefined} className="text-ice">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="text-volt underline-offset-4 hover:underline">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

import type { Metadata } from 'next';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: id,
    description: `Auditoria do contrato ${id}: cálculo determinístico, timeline jurídica e aprovação.`,
  };
}

export default function ContractLayout({ children }: { children: React.ReactNode }) {
  return children;
}

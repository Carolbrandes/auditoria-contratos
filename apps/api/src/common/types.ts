export type UserRole = 'AUDITOR' | 'SUPERVISOR';

export type AuthenticatedUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Regional autoritativa: vem do token/sessão, nunca do cliente. */
  regional: string;
};

export type ExceptionStatus = 'PENDENTE' | 'APROVADA' | 'REJEITADA';
export type DecisionAction = 'APROVAR' | 'REJEITAR';
export type InvoiceType = 'FATURA' | 'ESTORNO';

export const REJECTION_CATEGORIES = [
  'FALSO_POSITIVO',
  'DIVERGENCIA_ACEITA',
  'DOCUMENTACAO_INSUFICIENTE',
  'ERRO_CALCULO',
  'OUTRO',
] as const;

export type RejectionCategory = (typeof REJECTION_CATEGORIES)[number];

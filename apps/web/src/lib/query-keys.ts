export const queryKeys = {
  me: ['me'] as const,
  tipos: ['tipos'] as const,
  exceptions: (params: string) => ['exceptions', params] as const,
  exceptionsRoot: ['exceptions'] as const,
  workspace: (contractId: string, exceptionId: string) =>
    ['workspace', contractId, exceptionId] as const,
  workspaceRoot: ['workspace'] as const,
  contracts: ['contracts'] as const,
};

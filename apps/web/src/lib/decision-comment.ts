const DANGEROUS_MARKUP =
  /<\/?[a-z][^>]*>|javascript\s*:|data\s*:\s*text\/html|on\w+\s*=/i;

export function containsDangerousMarkup(input: string): boolean {
  return DANGEROUS_MARKUP.test(input);
}

export function rejectionCommentError(comentario: string): string | null {
  const trimmed = comentario.trim();
  if (trimmed.length < 12) {
    return 'Comentário de rejeição precisa ter ao menos 12 caracteres.';
  }
  if (containsDangerousMarkup(trimmed)) {
    return 'Comentário de rejeição não pode conter HTML ou script.';
  }
  return null;
}

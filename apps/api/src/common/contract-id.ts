import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const CONTRACT_ID = /^[A-Z0-9][A-Z0-9-]{2,31}$/;

export function assertContractId(value: string): string {
  const normalized = value.trim().toUpperCase();
  if (!CONTRACT_ID.test(normalized)) {
    throw new BadRequestException('Identificador de contrato inválido');
  }
  return normalized;
}

@Injectable()
export class ParseContractIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    return assertContractId(value);
  }
}

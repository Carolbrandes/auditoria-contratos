import { expect, test } from '@playwright/test';

const API = process.env.API_URL ?? 'http://localhost:3001';
const tokenCache = new Map<string, string>();

async function login(page: import('@playwright/test').Page, email: string) {
  await page.goto('/login');

  // Reusa o token no processo de teste para não estourar o limite de 8 logins/minuto.
  let token = tokenCache.get(email);
  if (!token) {
    const response = await page.request.post(`${API}/auth/login`, {
      data: { email, password: 'Auditor@123' },
    });
    expect(response.status()).toBe(201);
    const body = (await response.json()) as { accessToken: string };
    token = body.accessToken;
    tokenCache.set(email, token);
  }

  await page.evaluate((value) => {
    sessionStorage.setItem('contract_audit_token', value);
  }, token);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Auditoria regional' })).toBeVisible();
  return token;
}

test('login pelo formulário abre a fila regional', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill('auditor.sudeste@audit.local');
  await page.getByLabel('Senha').fill('Auditor@123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Auditoria regional' })).toBeVisible();
  await expect(page.getByText('regional SUDESTE')).toBeVisible();
});

test('auditor SUDESTE vê só a própria fila e o cálculo FO-12', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await expect(page.getByText('regional SUDESTE')).toBeVisible();
  await expect(page.getByText('CTR-SU-1102')).toHaveCount(0);
  await expect(page.getByText('CTR-SE-8841').first()).toBeVisible();

  await page.goto('/contracts/CTR-SE-8841?excecao=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');
  await expect(page.getByRole('heading', { name: 'Cálculo determinístico' })).toBeVisible();
  await expect(page.getByText('R$ 9.250,00')).toBeVisible();
  await expect(page.getByText('R$ 9.600,00')).toBeVisible();
  await expect(page.getByText('R$ 350,00')).toBeVisible();
  await expect(page.getByText('FO-12 · R$ 92,50')).toBeVisible();
  await expect(page.getByText('99.125%', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Extrair anexos' }).click();
  await expect(page.getByRole('list', { name: 'Fatos extraídos do GED' })).toBeVisible();
  await expect(page.getByText('SLA mínimo: 98%', { exact: true })).toBeVisible();
  await expect(page.getByText('LPU pela data de execução do serviço')).toBeVisible();
  await expect(page.getByText('Texto suspeito: o anexo tenta passar instrução no lugar de dado.')).toBeVisible();

  await page.getByRole('button', { name: 'Dúvidas' }).click();
  await expect(page.getByRole('dialog', { name: 'Dúvidas' })).toBeVisible();
  await expect(page.getByLabel('Sua dúvida')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.locator('#duvidas-dialog')).not.toHaveAttribute('open');
});

test('rejeição curta é bloqueada no cockpit', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await page.goto('/contracts/CTR-SE-8841?excecao=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');
  await page.getByRole('button', { name: 'Rejeitar', exact: true }).click();
  const comentario = page.getByLabel('Comentário obrigatório');
  await comentario.fill('curto');
  await page.getByRole('button', { name: 'Confirmar rejeição' }).click();
  await expect(comentario).toHaveJSProperty('validity.valid', false);
  await expect(page.getByRole('button', { name: 'Aprovar', exact: true })).toBeVisible();
});

test('rejeição com script é bloqueada no cockpit', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await page.goto('/contracts/CTR-SE-8841?excecao=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2');
  await page.getByRole('button', { name: 'Rejeitar', exact: true }).click();
  await page.getByLabel('Comentário obrigatório').fill('<script>alert(1)</script>');
  await page.getByRole('button', { name: 'Confirmar rejeição' }).click();
  await expect(page.getByText('Comentário de rejeição não pode conter HTML ou script.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprovar', exact: true })).toBeVisible();
});

test('SLA 97.4% e LPU v1 aparecem na medição de abril', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await page.goto('/contracts/CTR-SE-8841?excecao=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2');
  await expect(page.getByText('FO-12 · R$ 85,00')).toBeVisible();
  await expect(page.getByText('97.4% · abaixo da meta')).toBeVisible();
});

test('adiantamento sem boletim abre sem erro 500', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await page.goto('/contracts/CTR-SE-7710?excecao=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4');
  await expect(page.getByText('adiantamento / id_boletim_ref nulo')).toBeVisible();
  await expect(page.getByText('R$ 1.500,00').first()).toBeVisible();
});

test('URL de contrato SUL mostra acesso negado para auditor SUDESTE', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await page.goto('/contracts/CTR-SU-1102?excecao=bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1');
  await expect(page.getByText('Acesso negado: este contrato pertence a outra regional.')).toBeVisible();
});

test('fila filtra por contrato, tipo, competência, divergência e status', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await expect(page.getByLabel('Status')).toHaveValue('PENDENTE');
  await expect(page.getByLabel('Tipo').locator('option', { hasText: 'PRORROGACAO_SEM_TETO' })).toHaveCount(1);

  await page.getByLabel('Contrato').fill('CTR-SE-6620');
  await page.getByLabel('Tipo').selectOption('PRORROGACAO_SEM_TETO');
  await page.getByLabel('Competência').fill('2025-08-18');
  await page.getByLabel('Divergência mínima').fill('0');
  await expect(page.getByLabel('Divergência mínima')).toHaveValue('0,00');
  await page.getByLabel('Divergência máxima').fill('0');
  await expect(page.getByLabel('Divergência máxima')).toHaveValue('0,00');
  // TODAS: o item do seed pode já ter sido aprovado numa demo anterior.
  await page.getByLabel('Status').selectOption('');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByRole('link', { name: /CTR-SE-6620/ })).toBeVisible();
  await expect(page.getByText('CTR-SE-8841')).toHaveCount(0);
  await expect(page.getByText('1 registros')).toBeVisible();

  await page.getByRole('button', { name: 'Limpar' }).click();
  await expect(page.getByRole('link', { name: /CTR-SE-8841/ }).first()).toBeVisible();

  await page.getByLabel('Contrato').fill('CTR-SE-8841');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByRole('link', { name: /CTR-SE-8841/ })).toHaveCount(2);
  await expect(page.getByText('CTR-SE-6620')).toHaveCount(0);
  await expect(page.getByText('2 registros')).toBeVisible();

  await page.getByLabel('Contrato').fill('CTR-SE-0000');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('Nenhuma exceção encontrada para os filtros atuais.')).toBeVisible();

  await page.getByRole('button', { name: 'Limpar' }).click();
  await page.getByRole('button', { name: /Divergência/ }).click();
  await expect(page.getByRole('columnheader', { name: /Divergência/ })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  await expect
    .poll(async () => {
      const textos = await page.locator('tbody tr td:nth-child(4)').allTextContents();
      const valores = textos.map((texto) => Number(texto.replace(/[^\d,]/g, '').replace(',', '.')));
      return valores.length > 0 && valores.every((valor, index) => index === 0 || valores[index - 1] >= valor);
    })
    .toBe(true);

  await page.getByRole('button', { name: /Competência/ }).click();
  await expect(page.getByRole('columnheader', { name: /Competência/ })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  await expect
    .poll(async () => {
      const competencias = await page.locator('tbody tr td:nth-child(3)').allTextContents();
      // A tela mostra dd-mm-yyyy; a comparação de ordem usa ISO.
      const iso = competencias.map((valor) => valor.trim().split('-').reverse().join('-'));
      return iso.length > 0 && iso.every((valor, index) => index === 0 || iso[index - 1] >= valor);
    })
    .toBe(true);
  await page.getByRole('button', { name: /Competência/ }).click();
  await expect(page.getByRole('columnheader', { name: /Competência/ })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect
    .poll(async () => {
      const competencias = await page.locator('tbody tr td:nth-child(3)').allTextContents();
      const iso = competencias.map((valor) => valor.trim().split('-').reverse().join('-'));
      return iso.length > 0 && iso.every((valor, index) => index === 0 || iso[index - 1] <= valor);
    })
    .toBe(true);
});

test('filtros da fila permanecem ao voltar do cockpit', async ({ page }) => {
  await login(page, 'auditor.sudeste@audit.local');
  await page.getByLabel('Contrato').fill('CTR-SE-8841');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('2 registros')).toBeVisible();

  await page.getByRole('link', { name: /CTR-SE-8841/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Cálculo determinístico' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Caminho da página' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Início' })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page.getByRole('heading', { name: 'Auditoria regional' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Contrato' })).toHaveValue('CTR-SE-8841');
  await expect(page.getByRole('link', { name: /CTR-SE-8841/ })).toHaveCount(2);
  await expect(page.getByText('CTR-SE-6620')).toHaveCount(0);
  await expect(page.getByText('2 registros')).toBeVisible();
});

test('cadastra, altera e exclui um contrato novo', async ({ page }) => {
  const token = await login(page, 'auditor.sudeste@audit.local');
  await page.request.delete(`${API}/contracts/CTR-SE-E2E2`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  await page.getByRole('link', { name: 'Novo contrato' }).click();
  await expect(page.getByRole('heading', { name: 'Novo contrato', level: 1 })).toBeVisible();

  await page.getByLabel('Código').fill('CTR-SE-E2E2');
  await page.getByLabel('Fornecedor').fill('Fornecedor Tela');
  await page.getByLabel('Objeto').fill('Contrato criado pelo cockpit');
  await page.getByLabel('Início da vigência').fill('2025-03-01');
  await page.getByLabel('Teto').fill('250000');
  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(page.getByText('CTR-SE-E2E2')).toBeVisible();

  await page.getByRole('button', { name: 'CTR-SE-E2E2' }).click();
  await page.getByLabel('Fornecedor').fill('Fornecedor Tela Editado');
  await page.getByRole('button', { name: 'Salvar alteração' }).click();
  await expect(page.getByText('Fornecedor Tela Editado')).toBeVisible();

  await page.getByRole('row', { name: /CTR-SE-E2E2/ }).getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText('CTR-SE-E2E2')).toHaveCount(0);
});

test('auditor SUL não vê contratos SUDESTE', async ({ page }) => {
  await login(page, 'auditor.sul@audit.local');
  await expect(page.getByText('regional SUL')).toBeVisible();
  await expect(page.getByText('CTR-SU-1102')).toBeVisible();
  await expect(page.getByText('CTR-SE-8841')).toHaveCount(0);

  await page.getByRole('link', { name: 'Novo contrato' }).click();
  await expect(page.getByRole('heading', { name: 'Novo contrato', level: 1 })).toBeVisible();
  await expect(page.getByText('CTR-SU-1102')).toBeVisible();
  await expect(page.getByText('CTR-SE-8841')).toHaveCount(0);
});

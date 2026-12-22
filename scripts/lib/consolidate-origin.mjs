/**
 * Lê uma linha de tb_contratos_mestre e devolve versões históricas.
 * A origem guarda um contrato só, com aditivos em colunas e eventos em ds_obs_juridica.
 * A aplicação guarda uma versão por intervalo, sem escrever de volta na origem.
 */

const BR_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function toIso(value) {
  const match = BR_DATE.exec(String(value ?? '').trim());
  if (!match) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function shiftIso(iso, days) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function readLine(obs, label) {
  const match = String(obs).match(new RegExp(`^${label}:\\s*(.+)$`, 'im'));
  return match ? match[1].trim() : '';
}

export function parseLegalEvents(obs) {
  const events = [];
  for (const rawLine of String(obs ?? '').split('\n')) {
    const line = rawLine.trim();
    const suspension = line.match(/^SUSPENSAO\s+(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})$/i);
    if (suspension) {
      events.push({
        tipo: 'SUSPENSAO',
        inicio: toIso(suspension[1]),
        fim: toIso(suspension[2]),
      });
      continue;
    }
    const retomada = line.match(/^RETOMADA\s+(\d{2}\/\d{2}\/\d{4})$/i);
    if (retomada) {
      events.push({ tipo: 'RETOMADA', inicio: toIso(retomada[1]) });
      continue;
    }
    const aditivo = line.match(/^ADITIVO\s+([12])\s+(\d{2}\/\d{2}\/\d{4})$/i);
    if (aditivo) {
      events.push({ tipo: 'ADITIVO', numero: Number(aditivo[1]), inicio: toIso(aditivo[2]) });
      continue;
    }
    const prorrogacao = line.match(/^PRORROGACAO\s+(\d{2}\/\d{2}\/\d{4})$/i);
    if (prorrogacao) {
      events.push({ tipo: 'PRORROGACAO', inicio: toIso(prorrogacao[1]) });
      continue;
    }
    const encerramento = line.match(/^ENCERRAMENTO\s+(\d{2}\/\d{2}\/\d{4})$/i);
    if (encerramento) {
      events.push({ tipo: 'ENCERRAMENTO', inicio: toIso(encerramento[1]) });
    }
  }
  return events.sort((left, right) => left.inicio.localeCompare(right.inicio));
}

export function consolidateContract(row) {
  const inicio = toIso(row.dt_inicio_orig);
  const fimOriginal = toIso(row.dt_fim_orig);
  const fimProrrogado = toIso(row.dt_prorrogacao_fim);
  const tetoInicial = Number(row.vl_teto_inicial);
  const tetoAditivo1 = tetoInicial + Number(row.vl_aditivo_1 ?? 0);
  const tetoAditivo2 = tetoAditivo1 + Number(row.vl_aditivo_2 ?? 0);
  const fornecedor = readLine(row.ds_obs_juridica, 'FORNECEDOR') || row.cd_contrato;
  const objeto = readLine(row.ds_obs_juridica, 'OBJETO') || row.cd_categoria;
  const events = parseLegalEvents(row.ds_obs_juridica);

  const versions = [];
  let cursor = inicio;
  let teto = tetoInicial;
  let status = 'VIGENTE';
  let versao = 1;

  function push(end, nextStatus = status) {
    if (!cursor || (end && end < cursor)) {
      return;
    }
    versions.push({
      cd_contrato: row.cd_contrato,
      nr_versao: versao,
      cd_regional: row.cd_regional,
      cd_categoria: row.cd_categoria,
      nm_fornecedor: fornecedor,
      ds_objeto: objeto,
      dt_inicio_vigencia: cursor,
      dt_fim_vigencia: end,
      vl_teto_contratual: teto,
      st_contrato: nextStatus,
      fl_origem: true,
    });
    versao += 1;
  }

  for (const event of events) {
    if (event.tipo === 'SUSPENSAO') {
      push(shiftIso(event.inicio, -1), 'ENCERRADO');
      cursor = event.inicio;
      push(event.fim, 'SUSPENSO');
      cursor = shiftIso(event.fim, 1);
      status = 'VIGENTE';
      continue;
    }

    if (event.tipo === 'ENCERRAMENTO') {
      push(event.inicio, 'ENCERRADO');
      cursor = null;
      continue;
    }

    if (event.tipo === 'ADITIVO' || event.tipo === 'PRORROGACAO') {
      push(shiftIso(event.inicio, -1), 'ENCERRADO');
      cursor = event.inicio;
      status = 'VIGENTE';
      if (event.tipo === 'ADITIVO') {
        teto = event.numero === 2 ? tetoAditivo2 : tetoAditivo1;
      }
    }
  }

  if (cursor) {
    // Aditivo pode começar depois do fim original. Nesse caso a versão nova fica aberta,
    // salvo se houver dt_prorrogacao_fim.
    const fimAberto = fimOriginal && fimOriginal < cursor ? null : fimOriginal;
    const fim = status === 'ENCERRADO' ? cursor : fimProrrogado || fimAberto;
    push(fim, status);
  }

  return versions.filter((version) => version.dt_inicio_vigencia);
}

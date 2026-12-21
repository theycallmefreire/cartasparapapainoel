import { expect, test, type Page } from '@playwright/test';

// Pessoas e cartas de teste --------------------------------------------------
const ANA = '11111111-1111-4111-8111-111111111111'; // sem carta
const BIA = '22222222-2222-4222-8222-222222222222'; // com 1 carta
const CAIO = '33333333-3333-4333-8333-333333333333'; // conta antiga com 2 cartas
const DUDU = '44444444-4444-4444-8444-444444444444'; // carta removida por golpe

const BIA_LETTER = 'b0000000-0000-4000-8000-000000000001';
const CAIO_1 = 'c0000000-0000-4000-8000-000000000001';
const CAIO_2 = 'c0000000-0000-4000-8000-000000000002';
const DUDU_LETTER = 'd0000000-0000-4000-8000-000000000001';

const seed = (extra: Record<string, unknown> = {}) => ({
  users: [
    { id: ANA, nickname: 'ana' },
    { id: BIA, nickname: 'bia' },
    { id: CAIO, nickname: 'caio' },
    { id: DUDU, nickname: 'dudu', can_post: false },
  ],
  letters: [
    { id: BIA_LETTER, author_id: BIA, title: 'Uma bicicleta azul', body: 'Querido Papai Noel, quero uma bicicleta azul.', font: 'kalam', city: 'Palmas' },
    { id: CAIO_1, author_id: CAIO, title: 'Primeira carta', body: 'Um livro de dinossauros.' },
    { id: CAIO_2, author_id: CAIO, title: 'Segunda carta', body: 'Um videogame.' },
    { id: DUDU_LETTER, author_id: DUDU, title: 'Golpe', body: 'Me mande dinheiro.', status: 'removed' },
  ],
  ...extra,
});

// Ajudantes -------------------------------------------------------------------
async function resetDb(page: Page, extra: Record<string, unknown> = {}) {
  await page.request.post('/__test/reset', { data: seed(extra) });
}
async function db(page: Page) {
  return (await page.request.get('/__test/db')).json();
}

function token(sub: string) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub, role: 'authenticated', exp: 4102444800 })}.teste`;
}

/** Abre o site sem internet de fora; com `user`, já entra logado. */
async function open(page: Page, path: string, user?: string) {
  await page.route('https://challenges.cloudflare.com/**', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: "window.turnstile={render:(el,o)=>{setTimeout(()=>o.callback('ok'),20);return 'w1'},remove(){},reset(){}};",
    }),
  );
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, body: '{}' }));
  await page.route('https://github.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await page.route('https://*.supabase.co/**', (r) => r.abort());
  if (user) {
    const session = {
      access_token: token(user),
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 4102444800,
      user: { id: user, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
    };
    await page.addInitScript((s) => {
      localStorage.setItem('sb-uuqdeziesinqmoruqoas-auth-token', s);
    }, JSON.stringify(session));
  }
  await page.goto(path);
}

async function writeLetter(page: Page, opts: { title: string; body: string; font?: string }) {
  if (opts.font) await page.locator('.font-option', { hasText: opts.font }).click();
  await page.getByLabel('Título').fill(opts.title);
  await page.locator('textarea.handwriting').fill(opts.body);
  await expect(page.getByLabel('País')).toHaveValue('BR');
  await page.getByRole('button', { name: 'Enviar carta' }).click();
}

const wallTitles = (page: Page) => page.locator('.wall .letter-title button');

async function deleteWithReason(page: Page, reason: string) {
  const dialog = page.getByRole('dialog', { name: 'Apagar a minha carta' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Por que você quer apagar?').fill(reason);
  await dialog.getByRole('button', { name: /^Apagar/ }).click();
  await expect(dialog).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await resetDb(page);
});

// Mural ------------------------------------------------------------------------
test.describe('Mural', () => {
  test('mostra as cartas fechadas, com título; clicar abre e fecha o texto', async ({ page }) => {
    await open(page, '/');
    await expect(wallTitles(page)).toHaveText(['Uma bicicleta azul', 'Primeira carta', 'Segunda carta']);
    const card = page.locator('.letter-card', { hasText: 'Uma bicicleta azul' });
    await expect(card).toHaveClass(/font-kalam/);
    const title = card.locator('.letter-title button');
    await expect(title).toHaveAttribute('aria-expanded', 'false');
    await title.click();
    await expect(title).toHaveAttribute('aria-expanded', 'true');
    await expect(card.getByText('quero uma bicicleta azul')).toBeVisible();
    await title.click();
    await expect(title).toHaveAttribute('aria-expanded', 'false');
  });

  test('carta removida por golpe não aparece no mural', async ({ page }) => {
    await open(page, '/');
    await expect(wallTitles(page)).toHaveCount(3);
    await expect(page.getByText('Golpe')).toHaveCount(0);
  });

  test('mostra a contagem regressiva até o Natal', async ({ page }) => {
    await open(page, '/');
    await expect(page.getByRole('timer')).toContainText('Faltam para o Natal');
  });

  test('Sobre nós abre mesmo sem resposta do GitHub', async ({ page }) => {
    await open(page, '/');
    await page.getByRole('link', { name: 'Sobre nós' }).click();
    await expect(page.getByRole('heading', { name: 'Por que este site existe' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver o repositório' })).toHaveAttribute(
      'href',
      'https://github.com/theycallmefreire/cartasparapapainoel',
    );
  });
});

// Escrever -----------------------------------------------------------------------
test.describe('Escrever', () => {
  test('sem login pede para entrar', async ({ page }) => {
    await open(page, '/escrever');
    await expect(page.getByRole('button', { name: 'Entrar para escrever' })).toBeVisible();
  });

  test('escreve com título e letra escolhida; aparece no topo do mural', async ({ page }) => {
    await open(page, '/escrever', ANA);
    await expect(page.getByText('Dia 25 tem presente')).toBeVisible();
    await writeLetter(page, { title: 'Um trenó vermelho', body: 'Querido Papai Noel, quero um trenó.', font: 'Natalina' });

    await expect(page).toHaveURL(/\/carta\/.+\?enviada=1/);
    await expect(page.getByRole('heading', { name: 'Sua carta foi enviada' })).toBeVisible();
    await expect(page.locator('.paper .letter-title')).toHaveText('Um trenó vermelho');
    await expect(page.locator('.paper')).toHaveClass(/font-natal/);

    await page.getByRole('link', { name: 'Cartas para o Papai Noel' }).first().click();
    await expect(wallTitles(page).first()).toHaveText('Um trenó vermelho');
    await expect(page.locator('.letter-card').first()).toHaveClass(/font-natal/);

    const saved = (await db(page)).letters.find((l: { author_id: string }) => l.author_id === ANA);
    expect(saved).toMatchObject({ title: 'Um trenó vermelho', font: 'natal', country: 'BR' });
  });

  test('o X fecha o aviso de enviada e o compartilhar continua embaixo', async ({ page }) => {
    await open(page, '/escrever', ANA);
    await writeLetter(page, { title: 'Bola', body: 'Uma bola nova.' });
    await page.getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(page.getByRole('heading', { name: 'Sua carta foi enviada' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Compartilhar esta carta' })).toBeVisible();
    await expect(page).not.toHaveURL(/enviada=1/);
  });

  test('só uma carta por pessoa: depois de enviar, não aparece o formulário de novo', async ({ page }) => {
    await open(page, '/escrever', ANA);
    await writeLetter(page, { title: 'Bola', body: 'Uma bola nova.' });
    await expect(page.getByRole('heading', { name: 'Sua carta foi enviada' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Escrever carta' })).toHaveCount(0);

    await page.goto('/escrever');
    await expect(page.getByRole('heading', { name: 'Você já mandou a sua carta' })).toBeVisible();
    await expect(page.locator('textarea.handwriting')).toHaveCount(0); // o campo da carta (a janela de apagar tem outro)
  });

  test('a API também recusa a segunda carta (409)', async ({ page }) => {
    const res = await page.request.post('/api/letters', {
      headers: { Authorization: `Bearer ${token(BIA)}` },
      data: { title: 'Outra', body: 'Outra carta', country: 'BR', turnstile_token: 'ok' },
    });
    expect(res.status()).toBe(409);
    expect((await db(page)).letters.filter((l: { author_id: string }) => l.author_id === BIA)).toHaveLength(1);
  });

  test('sem título o botão de enviar fica desligado', async ({ page }) => {
    await open(page, '/escrever', ANA);
    await page.locator('textarea.handwriting').fill('Só o texto.');
    await expect(page.getByRole('button', { name: 'Enviar carta' })).toBeDisabled();
    await page.getByLabel('Título').fill('Agora sim');
    await expect(page.getByRole('button', { name: 'Enviar carta' })).toBeEnabled();
  });

  test('telefone na carta é recusado e nada é salvo', async ({ page }) => {
    await open(page, '/escrever', ANA);
    await writeLetter(page, { title: 'Me liga', body: 'Meu número é 63 99999-1234' });
    await expect(page.getByRole('alert')).toContainText('Não coloque links, e-mails ou telefones');
    await expect(page).toHaveURL(/\/escrever$/);
    expect((await db(page)).letters.some((l: { author_id: string }) => l.author_id === ANA)).toBe(false);
  });

  test('conta bloqueada por golpe não pode escrever', async ({ page }) => {
    await open(page, '/escrever', DUDU);
    await expect(page.getByRole('heading', { name: 'Esta conta não pode enviar cartas' })).toBeVisible();
  });

  test('depois de 24/12 o formulário não abre', async ({ page }) => {
    await resetDb(page, { closed: true });
    await open(page, '/escrever', ANA);
    await expect(page.getByRole('heading', { name: 'O correio fechou' })).toBeVisible();
  });
});

// Apagar --------------------------------------------------------------------------
test.describe('Apagar', () => {
  test('pela página da carta: pede motivo, apaga de vez e abre o formulário', async ({ page }) => {
    await open(page, `/carta/${BIA_LETTER}`, BIA);
    await page.getByRole('button', { name: 'Apagar minha carta' }).click();

    const dialog = page.getByRole('dialog', { name: 'Apagar a minha carta' });
    await expect(dialog.getByRole('button', { name: 'Apagar e escrever outra' })).toBeDisabled();
    await deleteWithReason(page, 'Quero escrever de outro jeito');

    // foi direto para escrever, com o formulário (não "você já mandou")
    await expect(page).toHaveURL(/\/escrever$/);
    await expect(page.getByLabel('Título')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Você já mandou a sua carta' })).toHaveCount(0);

    // sumiu do banco, o motivo ficou guardado
    const state = await db(page);
    expect(state.letters.some((l: { id: string }) => l.id === BIA_LETTER)).toBe(false);
    expect(state.reasons).toEqual([{ user_id: BIA, reason: 'Quero escrever de outro jeito' }]);

    // sumiu do mural e o link antigo diz "Carta não encontrada"
    await page.goto('/');
    await expect(wallTitles(page)).not.toContainText(['Uma bicicleta azul']);
    await page.goto(`/carta/${BIA_LETTER}`);
    await expect(page.getByRole('heading', { name: 'Carta não encontrada' })).toBeVisible();
  });

  test('cancelar não apaga nada (botão Cancelar, X e Esc)', async ({ page }) => {
    await open(page, `/carta/${BIA_LETTER}`, BIA);
    const dialog = page.getByRole('dialog', { name: 'Apagar a minha carta' });

    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await dialog.getByLabel('Por que você quer apagar?').fill('mudei de ideia');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await expect(page.locator('.paper .letter-title')).toHaveText('Uma bicicleta azul');
    expect((await db(page)).letters.some((l: { id: string }) => l.id === BIA_LETTER)).toBe(true);
    expect((await db(page)).reasons).toEqual([]);
  });

  test('ao reabrir, a janela vem limpa', async ({ page }) => {
    await open(page, `/carta/${BIA_LETTER}`, BIA);
    const dialog = page.getByRole('dialog', { name: 'Apagar a minha carta' });
    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await dialog.getByLabel('Por que você quer apagar?').fill('rascunho');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await expect(dialog.getByLabel('Por que você quer apagar?')).toHaveValue('');
  });

  test('"Você já mandou": apagar e escrever outra, e a nova aparece no lugar', async ({ page }) => {
    await open(page, '/escrever', BIA);
    await expect(page.getByRole('heading', { name: 'Você já mandou a sua carta' })).toBeVisible();
    await page.getByRole('button', { name: 'Apagar e escrever outra' }).click();
    await deleteWithReason(page, 'Quero trocar o pedido');

    await expect(page.getByLabel('Título')).toBeVisible();
    await writeLetter(page, { title: 'Um patinete', body: 'Agora quero um patinete.', font: 'Máquina' });
    await expect(page.locator('.paper .letter-title')).toHaveText('Um patinete');

    await page.goto('/');
    await expect(wallTitles(page).first()).toHaveText('Um patinete');
    await expect(wallTitles(page)).not.toContainText(['Uma bicicleta azul']);
  });

  test('em "Minhas cartas": some da lista e abre o formulário', async ({ page }) => {
    await open(page, '/minhas-cartas', BIA);
    await expect(page.locator('.mine-list .letter-title')).toHaveText(['Uma bicicleta azul']);
    await page.getByRole('button', { name: 'Apagar carta' }).click();
    await deleteWithReason(page, 'teste');
    await expect(page).toHaveURL(/\/escrever$/);
    await page.goto('/minhas-cartas');
    await expect(page.getByText('Você ainda não escreveu nenhuma carta.')).toBeVisible();
  });

  test('conta antiga com 2 cartas: apaga uma, fica em "Minhas cartas" com a outra', async ({ page }) => {
    await open(page, '/minhas-cartas', CAIO);
    await expect(page.locator('.mine-list .letter-title')).toHaveCount(2);

    await page.locator('.mine-list li', { hasText: 'Primeira carta' }).getByRole('button', { name: 'Apagar carta' }).click();
    await deleteWithReason(page, 'sobrou uma');
    await expect(page).toHaveURL(/\/minhas-cartas$/);
    await expect(page.locator('.mine-list .letter-title')).toHaveText(['Segunda carta']);

    await page.getByRole('button', { name: 'Apagar carta' }).click();
    await deleteWithReason(page, 'agora a outra');
    await expect(page).toHaveURL(/\/escrever$/);
    await expect(page.getByLabel('Título')).toBeVisible();
  });

  test('mural antigo em cache: a carta apagada não volta a aparecer para quem apagou', async ({ page }) => {
    await resetDb(page, { staleList: true }); // a API devolve o mural de antes, como um cache atrasado
    await open(page, `/carta/${BIA_LETTER}`, BIA);
    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await deleteWithReason(page, 'cache');
    await page.goto('/');
    await expect(wallTitles(page)).toHaveCount(2);
    await expect(wallTitles(page)).not.toContainText(['Uma bicicleta azul']);
    await page.goto(`/carta/${BIA_LETTER}`);
    await expect(page.getByRole('heading', { name: 'Carta não encontrada' })).toBeVisible();
  });

  test('mural antigo em cache: a carta recém-enviada já aparece no topo', async ({ page }) => {
    await resetDb(page, { staleList: true });
    await open(page, '/escrever', ANA);
    await writeLetter(page, { title: 'Recém-enviada', body: 'Oi Papai Noel.' });
    await expect(page.getByRole('heading', { name: 'Sua carta foi enviada' })).toBeVisible();
    await page.getByRole('link', { name: 'Cartas para o Papai Noel' }).first().click();
    await expect(wallTitles(page).first()).toHaveText('Recém-enviada');
  });

  test('a carta de outra pessoa não tem botão de apagar', async ({ page }) => {
    await open(page, `/carta/${BIA_LETTER}`, ANA);
    await expect(page.locator('.paper .letter-title')).toHaveText('Uma bicicleta azul');
    await expect(page.getByRole('button', { name: 'Apagar minha carta' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Denunciar' })).toBeVisible();
  });

  test('API: apagar carta de outra pessoa dá 404 e não apaga', async ({ page }) => {
    const res = await page.request.delete(`/api/me/letters/${BIA_LETTER}`, {
      headers: { Authorization: `Bearer ${token(ANA)}` },
      data: { reason: 'não é minha' },
    });
    expect(res.status()).toBe(404);
    expect((await db(page)).letters.some((l: { id: string }) => l.id === BIA_LETTER)).toBe(true);
  });

  test('API: sem motivo não apaga (400)', async ({ page }) => {
    const res = await page.request.delete(`/api/me/letters/${BIA_LETTER}`, {
      headers: { Authorization: `Bearer ${token(BIA)}` },
      data: { reason: '   ' },
    });
    expect(res.status()).toBe(400);
    expect((await db(page)).letters.some((l: { id: string }) => l.id === BIA_LETTER)).toBe(true);
  });

  test('API: apagar duas vezes, a segunda dá 404', async ({ page }) => {
    const del = () =>
      page.request.delete(`/api/me/letters/${BIA_LETTER}`, {
        headers: { Authorization: `Bearer ${token(BIA)}` },
        data: { reason: 'x' },
      });
    expect((await del()).status()).toBe(200);
    expect((await del()).status()).toBe(404);
  });

  test('carta removida por golpe: aparece o aviso e não há botão de apagar', async ({ page }) => {
    await open(page, '/minhas-cartas', DUDU);
    await expect(page.getByText('Esta carta foi removida por violar as regras')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apagar carta' })).toHaveCount(0);
  });

  test('depois de 24/12: apagar leva para "Minhas cartas" (não dá mais para escrever)', async ({ page }) => {
    await resetDb(page, { closed: true });
    await open(page, `/carta/${BIA_LETTER}`, BIA);
    await page.getByRole('button', { name: 'Apagar minha carta' }).click();
    await expect(page.getByRole('button', { name: 'Apagar carta', exact: true })).toBeVisible();
    await deleteWithReason(page, 'fechou');
    await expect(page).toHaveURL(/\/minhas-cartas$/);
  });
});

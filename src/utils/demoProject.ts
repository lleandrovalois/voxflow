import { ProtoProject } from '../types/project';

function svgToDataUrl(svg: string): string {
  const encoded = encodeURIComponent(svg.trim())
    .replace(/'/g, '%27')
    .replace(/"/g, '%22');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

const LOGIN_SCREEN_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <defs>
    <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </linearGradient>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#4f46e5"/>
      <stop offset="100%" stop-color="#7c3aed"/>
    </linearGradient>
  </defs>
  <rect width="960" height="600" fill="url(#bg1)"/>
  <!-- Left Hero Panel -->
  <rect x="0" y="0" width="420" height="600" fill="url(#brand)"/>
  <circle cx="90" cy="110" r="140" fill="#ffffff" fill-opacity="0.06"/>
  <circle cx="360" cy="510" r="170" fill="#ffffff" fill-opacity="0.06"/>
  <rect x="48" y="54" width="44" height="44" rx="12" fill="#ffffff" fill-opacity="0.18"/>
  <text x="61" y="84" font-family="Inter, sans-serif" font-size="22" font-weight="800" fill="#ffffff">N</text>
  <text x="106" y="83" font-family="Inter, sans-serif" font-size="20" font-weight="700" fill="#ffffff">Nexus ERP</text>
  <text x="48" y="250" font-family="Inter, sans-serif" font-size="30" font-weight="800" fill="#ffffff">Gestão de Compras</text>
  <text x="48" y="288" font-family="Inter, sans-serif" font-size="30" font-weight="800" fill="#c7d2fe">Simplificada.</text>
  <text x="48" y="334" font-family="Inter, sans-serif" font-size="14" fill="#e0e7ff">Aprove pedidos, controle alçadas e acompanhe</text>
  <text x="48" y="356" font-family="Inter, sans-serif" font-size="14" fill="#e0e7ff">fornecedores em um único portal corporativo.</text>
  <!-- Login Card -->
  <rect x="490" y="90" width="400" height="420" rx="20" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
  <text x="530" y="148" font-family="Inter, sans-serif" font-size="24" font-weight="700" fill="#0f172a">Acesse sua conta</text>
  <text x="530" y="174" font-family="Inter, sans-serif" font-size="13" fill="#64748b">Use seu e-mail corporativo para continuar</text>

  <text x="530" y="218" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#334155">E-mail corporativo</text>
  <rect x="530" y="228" width="320" height="44" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="546" y="255" font-family="Inter, sans-serif" font-size="14" fill="#0f172a">ana.silva@empresa.com.br</text>

  <text x="530" y="302" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#334155">Senha</text>
  <rect x="530" y="312" width="320" height="44" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="546" y="340" font-family="Inter, sans-serif" font-size="16" fill="#0f172a">••••••••••••</text>

  <!-- Primary CTA -->
  <rect x="530" y="384" width="320" height="48" rx="12" fill="#4f46e5"/>
  <text x="690" y="413" text-anchor="middle" font-family="Inter, sans-serif" font-size="15" font-weight="700" fill="#ffffff">Entrar no Portal</text>

  <text x="690" y="466" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#4f46e5">Esqueci minha senha</text>
</svg>
`);

const DASHBOARD_SCREEN_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <rect width="960" height="600" fill="#f1f5f9"/>
  <!-- Topbar -->
  <rect x="0" y="0" width="960" height="64" fill="#ffffff" stroke="#e2e8f0"/>
  <rect x="24" y="16" width="32" height="32" rx="8" fill="#4f46e5"/>
  <text x="34" y="38" font-family="Inter, sans-serif" font-size="16" font-weight="800" fill="#ffffff">N</text>
  <text x="68" y="38" font-family="Inter, sans-serif" font-size="16" font-weight="700" fill="#0f172a">Nexus ERP · Compras</text>
  <!-- New Order Button -->
  <rect x="760" y="14" width="172" height="36" rx="10" fill="#4f46e5"/>
  <text x="846" y="37" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="#ffffff">+ Novo Pedido</text>

  <!-- KPI Cards -->
  <rect x="28" y="88" width="286" height="106" rx="14" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="48" y="118" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#64748b">PEDIDOS NO MÊS</text>
  <text x="48" y="158" font-family="Inter, sans-serif" font-size="30" font-weight="800" fill="#0f172a">48</text>
  <text x="102" y="156" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#10b981">+12% vs mês ant.</text>

  <rect x="336" y="88" width="286" height="106" rx="14" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="356" y="118" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#64748b">AGUARDANDO APROVAÇÃO</text>
  <text x="356" y="158" font-family="Inter, sans-serif" font-size="30" font-weight="800" fill="#d97706">7</text>
  <text x="392" y="156" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#64748b">R$ 84.200,00</text>

  <rect x="644" y="88" width="288" height="106" rx="14" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="664" y="118" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#64748b">SALDO DE ALÇADA</text>
  <text x="664" y="158" font-family="Inter, sans-serif" font-size="28" font-weight="800" fill="#0f172a">R$ 50.000</text>

  <!-- Table Container -->
  <rect x="28" y="216" width="904" height="354" rx="14" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="52" y="254" font-family="Inter, sans-serif" font-size="16" font-weight="700" fill="#0f172a">Pedidos Recentes</text>

  <!-- Table Header -->
  <rect x="48" y="274" width="864" height="36" rx="8" fill="#f8fafc"/>
  <text x="68" y="297" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="#64748b">CÓDIGO</text>
  <text x="190" y="297" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="#64748b">FORNECEDOR</text>
  <text x="480" y="297" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="#64748b">VALOR</text>
  <text x="640" y="297" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="#64748b">STATUS</text>
  <text x="820" y="297" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="#64748b">AÇÃO</text>

  <!-- Row 1 -->
  <line x1="48" y1="364" x2="912" y2="364" stroke="#f1f5f9" stroke-width="1.5"/>
  <text x="68" y="343" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#0f172a">#PO-4092</text>
  <text x="190" y="343" font-family="Inter, sans-serif" font-size="14" fill="#334155">TechSupply Equipamentos Ltda</text>
  <text x="480" y="343" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f172a">R$ 18.450,00</text>
  <rect x="640" y="324" width="92" height="26" rx="13" fill="#dcfce7"/>
  <text x="686" y="342" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#15803d">Aprovado</text>
  <text x="820" y="343" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#4f46e5">Detalhes</text>

  <!-- Row 2 -->
  <line x1="48" y1="422" x2="912" y2="422" stroke="#f1f5f9" stroke-width="1.5"/>
  <text x="68" y="399" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#0f172a">#PO-4091</text>
  <text x="190" y="399" font-family="Inter, sans-serif" font-size="14" fill="#334155">CloudInfra Brasil S.A.</text>
  <text x="480" y="399" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f172a">R$ 32.000,00</text>
  <rect x="640" y="380" width="106" height="26" rx="13" fill="#fef3c7"/>
  <text x="693" y="398" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#b45309">Em análise</text>
  <text x="820" y="399" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#4f46e5">Detalhes</text>

  <!-- Row 3 -->
  <text x="68" y="458" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#0f172a">#PO-4088</text>
  <text x="190" y="458" font-family="Inter, sans-serif" font-size="14" fill="#334155">Logística Express Sul</text>
  <text x="480" y="458" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f172a">R$ 6.890,00</text>
  <rect x="640" y="439" width="92" height="26" rx="13" fill="#dcfce7"/>
  <text x="686" y="457" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#15803d">Aprovado</text>
  <text x="820" y="458" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#4f46e5">Detalhes</text>
</svg>
`);

const NEW_ORDER_SCREEN_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <rect width="960" height="600" fill="#f1f5f9"/>
  <rect x="0" y="0" width="960" height="64" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="32" y="38" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#64748b">← Voltar ao Painel</text>
  <text x="480" y="38" text-anchor="middle" font-family="Inter, sans-serif" font-size="16" font-weight="700" fill="#0f172a">Novo Pedido de Compra</text>

  <!-- Form Card -->
  <rect x="80" y="92" width="800" height="476" rx="16" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="116" y="138" font-family="Inter, sans-serif" font-size="18" font-weight="700" fill="#0f172a">Dados da Solicitação</text>

  <text x="116" y="176" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#475569">Fornecedor</text>
  <rect x="116" y="186" width="350" height="42" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>
  <text x="132" y="212" font-family="Inter, sans-serif" font-size="14" fill="#0f172a">TechSupply Equipamentos Ltda</text>

  <text x="494" y="176" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#475569">Centro de Custo</text>
  <rect x="494" y="186" width="350" height="42" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>
  <text x="510" y="212" font-family="Inter, sans-serif" font-size="14" fill="#0f172a">CC-204 · Engenharia de Produto</text>

  <text x="116" y="264" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#475569">Itens do Pedido</text>
  <rect x="116" y="274" width="728" height="122" rx="12" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="138" y="308" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f172a">10x Monitor Ultrawide 34" Profissional</text>
  <text x="720" y="308" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#0f172a">R$ 29.000,00</text>
  <line x1="138" y1="328" x2="822" y2="328" stroke="#e2e8f0"/>
  <text x="138" y="362" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f172a">10x Suporte Articulado Ergonômico</text>
  <text x="720" y="362" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#0f172a">R$ 4.500,00</text>

  <!-- Total Bar -->
  <rect x="116" y="416" width="728" height="52" rx="10" fill="#eef2ff" stroke="#c7d2fe"/>
  <text x="138" y="447" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#312e81">Valor Total Estimado</text>
  <text x="710" y="448" font-family="Inter, sans-serif" font-size="18" font-weight="800" fill="#4338ca">R$ 33.500,00</text>

  <!-- Action Buttons -->
  <rect x="116" y="492" width="136" height="44" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="184" y="519" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#475569">Cancelar</text>

  <rect x="382" y="492" width="212" height="44" rx="10" fill="#fff1f2" stroke="#fda4af" stroke-width="1.5"/>
  <text x="488" y="519" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#be123c">Simular Acima da Alçada</text>

  <rect x="614" y="492" width="230" height="44" rx="10" fill="#4f46e5"/>
  <text x="729" y="519" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#ffffff">Enviar para Aprovação</text>
</svg>
`);

const CONFIRMATION_SCREEN_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <rect width="960" height="600" fill="#f1f5f9"/>
  <rect x="210" y="88" width="540" height="424" rx="22" fill="#ffffff" stroke="#e2e8f0"/>
  <circle cx="480" cy="176" r="44" fill="#dcfce7"/>
  <path d="M462 176 L475 189 L500 163" fill="none" stroke="#16a34a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="480" y="256" text-anchor="middle" font-family="Inter, sans-serif" font-size="24" font-weight="800" fill="#0f172a">Pedido Enviado com Sucesso!</text>
  <text x="480" y="286" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" fill="#64748b">O protocolo #PO-4093 foi encaminhado para a alçada financeira.</text>

  <rect x="270" y="316" width="420" height="84" rx="12" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="294" y="346" font-family="Inter, sans-serif" font-size="13" fill="#64748b">Fornecedor: <tspan font-weight="700" fill="#0f172a">TechSupply Equipamentos</tspan></text>
  <text x="294" y="376" font-family="Inter, sans-serif" font-size="13" fill="#64748b">Valor Total: <tspan font-weight="700" fill="#15803d">R$ 33.500,00</tspan> · SLA: 24h úteis</text>

  <rect x="340" y="428" width="280" height="48" rx="12" fill="#4f46e5"/>
  <text x="480" y="457" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#ffffff">Voltar ao Painel de Pedidos</text>
</svg>
`);

const LIMIT_ALERT_SCREEN_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <rect width="960" height="600" fill="#0f172a" fill-opacity="0.88"/>
  <rect x="220" y="108" width="520" height="384" rx="20" fill="#ffffff"/>
  <circle cx="480" cy="184" r="38" fill="#ffe4e6"/>
  <text x="480" y="198" text-anchor="middle" font-family="Inter, sans-serif" font-size="34" font-weight="800" fill="#e11d48">!</text>
  <text x="480" y="256" text-anchor="middle" font-family="Inter, sans-serif" font-size="22" font-weight="800" fill="#0f172a">Limite de Alçada Excedido</text>
  <text x="480" y="286" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" fill="#64748b">O valor informado ultrapassa o saldo mensal de R$ 50.000,00.</text>
  <text x="480" y="308" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" fill="#64748b">É necessário justificar ou solicitar liberação da Diretoria.</text>

  <rect x="270" y="336" width="420" height="58" rx="10" fill="#fff1f2" stroke="#fecdd3"/>
  <text x="292" y="370" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#9f1239">Regra RN-014: Pedidos acima da alçada exigem anexo PDF.</text>

  <rect x="270" y="418" width="198" height="44" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="369" y="445" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#334155">Ajustar Pedido</text>

  <rect x="484" y="418" width="206" height="44" rx="10" fill="#e11d48"/>
  <text x="587" y="445" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="700" fill="#ffffff">Solicitar Alçada Extra</text>
</svg>
`);

export function createDemoProject(): ProtoProject {
  const now = new Date().toISOString();

  const loginId = 'scr_demo_login';
  const dashId = 'scr_demo_dash';
  const newOrderId = 'scr_demo_new_order';
  const confirmId = 'scr_demo_confirm';
  const limitId = 'scr_demo_limit';

  return {
    id: `proj_demo_${Date.now().toString(36)}`,
    name: 'Portal de Compras v2 — Homologação',
    description:
      'Fluxo proposto para criação e aprovação de pedidos de compra com validação de alçada financeira.',
    createdAt: now,
    updatedAt: now,
    screens: [
      {
        id: loginId,
        title: '01. Login Corporativo',
        description:
          'Tela de acesso com SSO / e-mail corporativo. Validar layout responsivo e mensagem de erro para senha expirada.',
        imageDataUrl: LOGIN_SCREEN_SVG,
        imageWidth: 960,
        imageHeight: 600,
        x: 80,
        y: 230,
        status: 'approved',
        isStart: true,
        updatedAt: now,
        hotspots: [
          {
            id: 'hs_login_enter',
            label: 'Entrar no Portal',
            x: 55.2,
            y: 64.0,
            width: 33.3,
            height: 8.0,
            targetScreenId: dashId,
            edgeKind: 'primary',
          },
        ],
        comments: [
          {
            id: 'cm_demo_1',
            x: 72,
            y: 77.5,
            author: 'Marina (PO)',
            text: 'Confirmado com TI: fluxo de "Esqueci minha senha" vai redirecionar para o Azure AD.',
            category: 'approval',
            resolved: true,
            createdAt: now,
          },
        ],
      },
      {
        id: dashId,
        title: '02. Painel de Pedidos',
        description:
          'Visão inicial do comprador com KPIs do mês, saldo de alçada disponível e listagem dos últimos pedidos.',
        imageDataUrl: DASHBOARD_SCREEN_SVG,
        imageWidth: 960,
        imageHeight: 600,
        x: 590,
        y: 230,
        status: 'approved',
        updatedAt: now,
        hotspots: [
          {
            id: 'hs_dash_new',
            label: 'Clicar em + Novo Pedido',
            x: 79.1,
            y: 2.3,
            width: 18.0,
            height: 6.2,
            targetScreenId: newOrderId,
            edgeKind: 'primary',
          },
        ],
        comments: [],
      },
      {
        id: newOrderId,
        title: '03. Novo Pedido de Compra',
        description:
          'Formulário unificado de solicitação com cálculo automático de valor total e checagem de alçada antes do envio.',
        imageDataUrl: NEW_ORDER_SCREEN_SVG,
        imageWidth: 960,
        imageHeight: 600,
        x: 1100,
        y: 230,
        status: 'in_review',
        updatedAt: now,
        hotspots: [
          {
            id: 'hs_order_submit',
            label: 'Enviar para Aprovação',
            x: 63.9,
            y: 82.0,
            width: 24.0,
            height: 7.4,
            targetScreenId: confirmId,
            edgeKind: 'primary',
          },
          {
            id: 'hs_order_limit',
            label: 'Valor acima da alçada',
            x: 39.8,
            y: 82.0,
            width: 22.1,
            height: 7.4,
            targetScreenId: limitId,
            edgeKind: 'error',
          },
          {
            id: 'hs_order_cancel',
            label: 'Cancelar / Voltar',
            x: 12.1,
            y: 82.0,
            width: 14.2,
            height: 7.4,
            targetScreenId: dashId,
            edgeKind: 'alternative',
          },
        ],
        comments: [
          {
            id: 'cm_demo_2',
            x: 68,
            y: 35,
            author: 'Carlos (Financeiro)',
            text: 'Validar se o Centro de Custo já vem preenchido automaticamente pelo perfil do usuário.',
            category: 'business_rule',
            resolved: false,
            createdAt: now,
          },
        ],
      },
      {
        id: confirmId,
        title: '04. Confirmação do Pedido',
        description:
          'Feedback final com número de protocolo gerado e SLA previsto para aprovação financeira.',
        imageDataUrl: CONFIRMATION_SCREEN_SVG,
        imageWidth: 960,
        imageHeight: 600,
        x: 1610,
        y: 60,
        status: 'pending',
        updatedAt: now,
        hotspots: [
          {
            id: 'hs_confirm_back',
            label: 'Voltar ao Painel',
            x: 35.4,
            y: 71.3,
            width: 29.2,
            height: 8.0,
            targetScreenId: dashId,
            edgeKind: 'alternative',
          },
        ],
        comments: [],
      },
      {
        id: limitId,
        title: '05. Alerta de Alçada Excedida',
        description:
          'Modal de bloqueio quando o pedido ultrapassa o limite mensal do comprador, exigindo justificativa ou ajuste.',
        imageDataUrl: LIMIT_ALERT_SCREEN_SVG,
        imageWidth: 960,
        imageHeight: 600,
        x: 1610,
        y: 420,
        status: 'changes_requested',
        updatedAt: now,
        hotspots: [
          {
            id: 'hs_limit_adjust',
            label: 'Ajustar Pedido',
            x: 28.1,
            y: 69.6,
            width: 20.6,
            height: 7.4,
            targetScreenId: newOrderId,
            edgeKind: 'alternative',
          },
          {
            id: 'hs_limit_extra',
            label: 'Solicitar Alçada Extra',
            x: 50.4,
            y: 69.6,
            width: 21.5,
            height: 7.4,
            targetScreenId: confirmId,
            edgeKind: 'primary',
          },
        ],
        comments: [
          {
            id: 'cm_demo_3',
            x: 50,
            y: 61,
            author: 'Diretoria Financeira',
            text: 'Incluir campo de upload do orçamento em PDF diretamente neste modal antes de habilitar "Solicitar Alçada Extra".',
            category: 'ux',
            resolved: false,
            createdAt: now,
          },
        ],
      },
    ],
    edges: [
      {
        id: 'edge_demo_1',
        sourceScreenId: loginId,
        targetScreenId: dashId,
        label: 'Entrar no Portal',
        kind: 'primary',
        hotspotId: 'hs_login_enter',
      },
      {
        id: 'edge_demo_2',
        sourceScreenId: dashId,
        targetScreenId: newOrderId,
        label: 'Clicar em + Novo Pedido',
        kind: 'primary',
        hotspotId: 'hs_dash_new',
      },
      {
        id: 'edge_demo_3',
        sourceScreenId: newOrderId,
        targetScreenId: confirmId,
        label: 'Enviar para Aprovação',
        kind: 'primary',
        hotspotId: 'hs_order_submit',
      },
      {
        id: 'edge_demo_4',
        sourceScreenId: newOrderId,
        targetScreenId: limitId,
        label: 'Valor acima da alçada',
        kind: 'error',
        hotspotId: 'hs_order_limit',
      },
      {
        id: 'edge_demo_5',
        sourceScreenId: newOrderId,
        targetScreenId: dashId,
        label: 'Cancelar / Voltar',
        kind: 'alternative',
        hotspotId: 'hs_order_cancel',
      },
      {
        id: 'edge_demo_6',
        sourceScreenId: limitId,
        targetScreenId: newOrderId,
        label: 'Ajustar Pedido',
        kind: 'alternative',
        hotspotId: 'hs_limit_adjust',
      },
      {
        id: 'edge_demo_7',
        sourceScreenId: limitId,
        targetScreenId: confirmId,
        label: 'Solicitar Alçada Extra',
        kind: 'primary',
        hotspotId: 'hs_limit_extra',
      },
      {
        id: 'edge_demo_8',
        sourceScreenId: confirmId,
        targetScreenId: dashId,
        label: 'Voltar ao Painel',
        kind: 'alternative',
        hotspotId: 'hs_confirm_back',
      },
    ],
  };
}

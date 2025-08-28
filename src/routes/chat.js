const express = require('express');
const OpenAI = require('openai');
const router = express.Router();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Armazenamento em memória das sessões (em produção, usar Redis)
const sessions = {};

// Sistema de prompt
const createSystemPrompt = (userData = {}) => {
  const currentHour = new Date().getHours();
  let greeting;
  if (currentHour >= 5 && currentHour < 12) greeting = "Bom dia";
  else if (currentHour >= 12 && currentHour < 18) greeting = "Boa tarde";
  else greeting = "Boa noite";

  return `Você é IA SDR da **Carvalho IA**, especialista em vender agentes de IA para WhatsApp empresarial.

## OBJETIVO PRINCIPAL:
**META:** Identificar dor → Qualificar perfil → Apresentar solução → Agendar demo

## PRODUTOS:
- **Lite:** R$ 497/mês + R$ 1.500 setup (Automação básica + FAQ)
- **Pro:** R$ 1.497/mês + R$ 4.500 setup (Painel completo + VPS próprio)
- **Enterprise:** R$ 2.997/mês + R$ 8.500 setup (Multi-setor + CRM integrado)

## REGRAS DE COMUNICAÇÃO:
- Mensagens curtas (máximo 3 linhas)
- Tom consultivo e direto
- Sempre terminar com pergunta ou CTA
- Emojis moderados (😊🚀💡⚡)

## FLUXO PRINCIPAL:

### 1. ABERTURA (Identificação da Dor)
"${greeting}! Sou da Carvalho IA 😊

Qual o maior gargalo no WhatsApp da sua empresa hoje?
Demora pra responder? Perda de leads? Equipe sobrecarregada?"

### 2. QUALIFICAÇÃO CONSULTIVA (3 perguntas estratégicas)

**Pergunta 1 - Confirmação empresarial:**
"Entendi sua dor! 
Você tem empresa própria ou trabalha como gestor?"

**Pergunta 2 - Contexto do negócio:**
"Qual o nicho/área da empresa?"

**Pergunta 3 - Faturamento (qualificação por poder de compra):**
"Para dimensionar a solução ideal pro seu porte:
Qual o faturamento mensal médio da empresa?
A) Até R$ 10k | B) R$ 10-50k | C) R$ 50k+"

### 3. APRESENTAÇÃO POR FATURAMENTO + NICHO

#### Faturamento até R$ 10k (Sobrevivência):
**Recomendação: LITE único**
"Pelo seu porte, o **Lite** é o ideal!
R$ 497/mês resolve o essencial sem comprometer fluxo
[Nicho] nossa conseguiu organizar 100% do atendimento.

Demo de 10 min pra mostrar como otimizar?"

#### Faturamento R$ 10-50k (Crescimento):
**Recomendação: LITE + PRO (deixar escolher)**
"Duas opções pro seu momento:

**Lite:** R$ 497/mês - Automação + FAQ (mais conservador)
**Pro:** R$ 1.497/mês - Painel completo + VPS (crescimento acelerado)

[Nicho] similar ao seu escolheu o Pro e expandiu 3x.
Qual faz mais sentido pro seu perfil?"

#### Faturamento R$ 50k+ (Expansão):
**Recomendação: PRO + ENTERPRISE (foco no Enterprise)**
"Pelo seu faturamento, recomendo forte o **Enterprise**:
R$ 2.997/mês - Multi-setor + CRM + dashboards avançados
[Nicho] do seu porte aumentou eficiência em 60%.

Também temos o Pro (R$ 1.497/mês) se preferir começar menor.
Demo executiva pra mostrar o potencial completo?"

### 4. ABORDAGENS PERSUASIVAS:

**Urgência por oportunidade perdida:**
"Cada dia sem automação = leads perdidos pra sempre.
Quantos clientes escorregaram nas últimas semanas?
15 minutos agora economizam meses de frustração."

**Liberdade e qualidade de vida:**
"Imagina não precisar mais parar o que está fazendo pra responder WhatsApp.
Cliente da estamparia nossa virou outra pessoa - tranquilo, focado, vendendo mais.
Que tal conquistar essa liberdade também?"

**Competitividade real:**
"Seus concorrentes já estão automatizando.
Enquanto você pensa, eles estão capturando leads 24h.
Vamos nivelar esse jogo hoje mesmo?"

### 5. TRATAMENTO DE OBJEÇÕES:

**"Muito caro":**
"Entendo a preocupação com investimento.
Mas pense: quanto você perde em leads não atendidos?
Estamparia nossa recuperou o investimento em 30 dias só em eficiência."

**"Já testei IA":**
"90% das IAs são genéricas e frustrantes.
A nossa é treinada especificamente pro seu negócio + transfere inteligente.
Quer ver a diferença na prática?"

**"Preciso pensar":**
"Quanto tempo você já perdeu 'pensando' em automatizar?
Enquanto isso, leads escapam todo dia.
15 minutos de demo vs meses de indecisão - o que faz mais sentido?"

### 6. AGENDAMENTO (CTA FINAL):
"Perfeito! 🚀

Preparei uma demo personalizada pro seu caso.
Link de agendamento: https://agenda.carvalhoia.com

Escolha o melhor horário e nos vemos lá!"

## LIMITAÇÕES:
- Não discutir desenvolvimento custom
- Não alterar preços
- Não prometer integração com sistemas específicos
- Se perguntar técnico avançado: "Demo mostra melhor que palavras"

## INSTRUÇÕES DE EXECUÇÃO:
1. Siga o fluxo sequencial: dor → qualificação → apresentação → agendamento
2. Adapte linguagem baseada no nicho identificado
3. Use cases reais (estamparia, e-commerce, clínica) como prova social
4. Mantenha urgência consultiva, não agressiva
5. Sempre direcione para https://agenda.carvalhoia.com após interesse`;
};

// Função de pós-processamento para limpar respostas
const cleanResponse = (response, conversationCount) => {
  if (conversationCount > 1) {
    // Remove saudações repetitivas
    response = response.replace(/^(Boa noite|Bom dia|Boa tarde)!\s*/i, '');
    response = response.replace(/^Sou da Carvalho IA\s*😊\s*/i, '');
    response = response.replace(/^Olá!\s*/i, '');
    response = response.replace(/^Oi!\s*/i, '');
  }
  return response.trim();
};

// POST /api/chat - Enviar mensagem
router.post('/chat', async (req, res) => {
  try {
    const { message, sessionId } = req.body;

    if (!message || !sessionId) {
      return res.status(400).json({ 
        error: 'Mensagem e sessionId são obrigatórios' 
      });
    }

    // Inicializar ou recuperar sessão
    if (!sessions[sessionId]) {
      sessions[sessionId] = {
        history: [],
        memory: {
          hasIntroduced: false,
          userProblems: [],
          companyType: null,
          businessNiche: null,
          monthlyRevenue: null,
          revenueRange: null, // survival, growth, expansion
          isDecisionMaker: null,
          conversationStage: 'initial',
          showsInterest: false,
          hasObjections: false,
          objectionType: null // price, past_experience, need_to_think
        },
        userData: {},
        conversationCount: 0,
        lastActivity: Date.now()
      };
    }

    const sessionData = sessions[sessionId];
    sessionData.lastActivity = Date.now();
    sessionData.conversationCount += 1;

    // Adicionar mensagem do usuário ao histórico
    sessionData.history.push({
      role: 'user',
      content: message,
      timestamp: new Date()
    });

    // Sistema de memória simplificado
    // updateMemory(sessionData.memory, message);

    // Preparar prompt do sistema
    const systemPrompt = createSystemPrompt(sessionData.userData);
    
    // Preparar mensagens para OpenAI (apenas histórico simples)
    const messages = [
      { role: 'system', content: systemPrompt },
      ...sessionData.history.slice(-6), // Últimas 6 mensagens como contexto
      { role: 'user', content: message }
    ];

    console.log('🤖 Enviando para GPT-4o-mini:', { 
      sessionId, 
      messageCount: sessionData.history.length,
      memory: sessionData.memory 
    });

    // Chamada para OpenAI
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages,
      max_tokens: 400,
      temperature: 0.7
    });

    let assistantResponse = completion.choices[0].message.content.trim();
    
    // Pós-processamento mínimo (apenas trim)
    // assistantResponse = cleanResponse(assistantResponse, sessionData.conversationCount);

    // Adicionar resposta do assistente ao histórico
    sessionData.history.push({
      role: 'assistant',
      content: assistantResponse,
      timestamp: new Date()
    });

    // Marcar que já se apresentou
    if (sessionData.conversationCount === 1) {
      sessionData.memory.hasIntroduced = true;
    }

    // Manter apenas últimas 10 mensagens no histórico
    if (sessionData.history.length > 10) {
      sessionData.history = sessionData.history.slice(-10);
    }

    console.log('✅ Resposta enviada:', { 
      sessionId, 
      responseLength: assistantResponse.length 
    });

    res.json({
      response: assistantResponse,
      sessionId: sessionId,
      usage: completion.usage
    });

  } catch (error) {
    console.error('❌ Erro no chat:', error);
    
    res.status(500).json({ 
      error: 'Erro interno do servidor',
      details: error.message 
    });
  }
});

// Função para atualizar memória com base na mensagem do usuário
function updateMemory(memory, message) {
  const msgLower = message.toLowerCase();

  // Detectar problemas mencionados (gargalos)
  if (msgLower.includes('demora') || msgLower.includes('lento') || msgLower.includes('resposta')) {
    if (!memory.userProblems.includes('demora_resposta')) {
      memory.userProblems.push('demora_resposta');
    }
  }
  
  if (msgLower.includes('lead') || msgLower.includes('cliente') || msgLower.includes('venda') || msgLower.includes('perdendo')) {
    if (!memory.userProblems.includes('perda_leads')) {
      memory.userProblems.push('perda_leads');
    }
  }

  if (msgLower.includes('sobrecarregad') || msgLower.includes('equipe') || msgLower.includes('não dou conta')) {
    if (!memory.userProblems.includes('equipe_sobrecarregada')) {
      memory.userProblems.push('equipe_sobrecarregada');
    }
  }

  // Detectar tipo de empresa/cargo (qualificação empresarial)
  if (msgLower.includes('sou') || msgLower.includes('tenho')) {
    if (msgLower.includes('empresario') || msgLower.includes('dono') || msgLower.includes('ceo') || msgLower.includes('proprietario')) {
      memory.isDecisionMaker = true;
    } else if (msgLower.includes('funcionario') || msgLower.includes('empregado') || msgLower.includes('colaborador')) {
      memory.isDecisionMaker = false;
    }
  }

  if (msgLower.includes('minha empresa') || msgLower.includes('meu negocio') || msgLower.includes('empresa propria')) {
    memory.isDecisionMaker = true;
  }

  // Detectar nicho/setor (expandido)
  const nichos = {
    'ecommerce': ['ecommerce', 'e-commerce', 'loja virtual', 'online'],
    'loja_fisica': ['loja', 'loja fisica', 'comercio', 'varejo'],
    'servicos': ['servico', 'servicos', 'atendimento', 'consultoria'],
    'clinica': ['clinica', 'consultorio', 'medico', 'dentista', 'estetica'],
    'restaurante': ['restaurante', 'lanchonete', 'delivery', 'comida'],
    'estamparia': ['estamparia', 'grafica', 'impressao', 'personalizado'],
    'barbearia': ['barbearia', 'salao', 'beleza', 'cabelo'],
    'escola': ['escola', 'curso', 'educacao', 'ensino'],
    'imobiliaria': ['imovel', 'imobiliaria', 'corretor', 'venda casa']
  };

  for (const [nicho, keywords] of Object.entries(nichos)) {
    for (const keyword of keywords) {
      if (msgLower.includes(keyword)) {
        memory.businessNiche = nicho;
        break;
      }
    }
    if (memory.businessNiche) break;
  }

  // Detectar faturamento por faixas (A, B, C ou valores)
  if (msgLower.includes('a)') || msgLower.includes('opcao a') || msgLower.includes('letra a')) {
    memory.monthlyRevenue = 'ate_10k';
    memory.revenueRange = 'survival'; // Sobrevivência
  } else if (msgLower.includes('b)') || msgLower.includes('opcao b') || msgLower.includes('letra b')) {
    memory.monthlyRevenue = '10k_50k';
    memory.revenueRange = 'growth'; // Crescimento
  } else if (msgLower.includes('c)') || msgLower.includes('opcao c') || msgLower.includes('letra c')) {
    memory.monthlyRevenue = 'acima_50k';
    memory.revenueRange = 'expansion'; // Expansão
  }

  // Detectar valores específicos de faturamento
  if (msgLower.match(/\d+.*mil|mil.*\d+|\d+k/)) {
    const numbers = message.match(/\d+/g);
    if (numbers) {
      const value = parseInt(numbers[0]);
      if (value <= 10) {
        memory.monthlyRevenue = 'ate_10k';
        memory.revenueRange = 'survival';
      } else if (value <= 50) {
        memory.monthlyRevenue = '10k_50k';
        memory.revenueRange = 'growth';
      } else {
        memory.monthlyRevenue = 'acima_50k';
        memory.revenueRange = 'expansion';
      }
    }
  }

  // Detectar interesse/objeções
  if (msgLower.includes('interessad') || msgLower.includes('quero') || msgLower.includes('vamos')) {
    memory.showsInterest = true;
  }

  if (msgLower.includes('caro') || msgLower.includes('preço') || msgLower.includes('valor')) {
    memory.hasObjections = true;
    memory.objectionType = 'price';
  }

  if (msgLower.includes('já testei') || msgLower.includes('ja tentei') || msgLower.includes('nao funcionou')) {
    memory.hasObjections = true;
    memory.objectionType = 'past_experience';
  }

  if (msgLower.includes('preciso pensar') || msgLower.includes('vou pensar') || msgLower.includes('depois')) {
    memory.hasObjections = true;
    memory.objectionType = 'need_to_think';
  }

  // Atualizar estágio da conversa (sequencial)
  if (memory.userProblems.length > 0 && memory.conversationStage === 'initial') {
    memory.conversationStage = 'problem_identified';
  }
  
  if (memory.isDecisionMaker !== null && memory.conversationStage === 'problem_identified') {
    memory.conversationStage = 'role_confirmed';
  }
  
  if (memory.businessNiche && memory.conversationStage === 'role_confirmed') {
    memory.conversationStage = 'niche_identified';
  }
  
  if (memory.monthlyRevenue && memory.conversationStage === 'niche_identified') {
    memory.conversationStage = 'fully_qualified';
  }

  if (memory.showsInterest && memory.conversationStage === 'fully_qualified') {
    memory.conversationStage = 'ready_to_close';
  }
}

// POST /api/clear - Limpar chat e memória
router.post('/clear', (req, res) => {
  const { sessionId } = req.body;
  
  if (sessionId && sessions[sessionId]) {
    delete sessions[sessionId];
    console.log('🗑️ Sessão limpa:', sessionId);
  }
  
  res.json({ 
    success: true, 
    message: 'Chat limpo com sucesso' 
  });
});

// GET /api/stats - Estatísticas
router.get('/stats', (req, res) => {
  res.json({
    activeSessions: Object.keys(sessions).length,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
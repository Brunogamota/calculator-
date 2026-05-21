"use client";

import { useEffect, useMemo, useState } from "react";

/* ===========================================================
   Tipos e dados estáticos
   =========================================================== */

type Answers = {
  faturamento: string;
  taxa: number;
  antecipacao: string;
  recusa: string;
  chargeback: string;
  vendaPerdida: string;
};

type QuestionKey = keyof Answers;

type OptionQuestion = {
  key: QuestionKey;
  type: "options";
  title: string;
  options: string[];
};

type SliderQuestion = {
  key: QuestionKey;
  type: "slider";
  title: string;
};

type Question = OptionQuestion | SliderQuestion;

const QUESTIONS: Question[] = [
  {
    key: "faturamento",
    type: "options",
    title: "Qual o faturamento mensal do seu e-commerce?",
    options: [
      "Até R$ 100 mil",
      "R$ 100 mil – R$ 300 mil",
      "R$ 300 mil – R$ 1 milhão",
      "Acima de R$ 1 milhão",
    ],
  },
  {
    key: "taxa",
    type: "slider",
    title: "Qual taxa você acha que paga hoje?",
  },
  {
    key: "antecipacao",
    type: "options",
    title: "Você antecipa seus recebíveis?",
    options: ["Sim, sempre", "Às vezes", "Não costumo"],
  },
  {
    key: "recusa",
    type: "options",
    title: "Se uma venda for recusada, o que acontece?",
    options: [
      "A venda é perdida",
      "Tentamos de novo na mesma adquirente",
      "Tentamos automaticamente em outra adquirente",
      "Não sei ao certo",
    ],
  },
  {
    key: "chargeback",
    type: "options",
    title: "Qual sua taxa de chargeback?",
    options: [
      "Nunca calculei",
      "Menos de 0,5%",
      "Entre 0,5% e 1%",
      "Mais de 1%",
    ],
  },
  {
    key: "vendaPerdida",
    type: "options",
    title: "Já perdeu uma venda grande sem entender por quê?",
    options: ["Sim, acontece com frequência", "Raramente", "Nunca percebi"],
  },
];

const LOADING_MESSAGES = [
  "Analisando seu perfil de pagamentos...",
  "Calculando exposição a chargeback...",
  "Gerando diagnóstico...",
];

const TESTIMONIALS = [
  {
    initials: "JM",
    name: "Júlia M.",
    role: "Diretora de e-commerce · Moda feminina · R$ 400k/mês",
    quote:
      "Achei que pagava 2,8%. Com antecipação a conta fechava em 4,3%. Foi a primeira vez que alguém me mostrou a taxa de verdade.",
  },
  {
    initials: "RA",
    name: "Rafael A.",
    role: "Sócio · Suplementos · R$ 1,2M/mês",
    quote:
      "O diagnóstico apontou que eu perdia R$ 22 mil por mês em recusas que dava pra reroteár. Em 6 semanas a gente reverteu metade.",
  },
  {
    initials: "CL",
    name: "Camila L.",
    role: "Head de operações · Decoração · R$ 250k/mês",
    quote:
      "Achei que o problema era preço de adquirente. Era resiliência. Minha base caía toda terça à noite e ninguém via.",
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Preciso trocar de adquirente pra usar?",
    a: "Não. A Reborn orquestra as adquirentes que você já tem. Os contratos vigentes continuam, e a gente roteia cada transação pra onde faz mais sentido — com base em custo, taxa de aprovação e regra de negócio.",
  },
  {
    q: "Quanto tempo leva pra integrar?",
    a: "De 3 a 10 dias úteis dependendo da plataforma. Em Shopify, VTEX ou Nuvemshop o caminho é mais curto. Em plataforma própria o nosso time entra junto com o seu.",
  },
  {
    q: "Funciona com Shopify, VTEX e WooCommerce?",
    a: "Sim. Integração nativa com Shopify, VTEX, Nuvemshop, WooCommerce e Magento. Pra plataforma própria, integração via API REST documentada.",
  },
  {
    q: "E se uma adquirente cair no meio do dia?",
    a: "O roteamento detecta a queda em segundos e redireciona pra próxima do seu fallback. Você não perde venda enquanto o concorrente está fora do ar.",
  },
  {
    q: "Quanto custa?",
    a: "Modelo simples: pequena fee por transação processada na orquestração — sem mensalidade, sem setup. Em geral, a economia em recusas evitadas no primeiro mês já paga a fee.",
  },
  {
    q: "Os dados do meu e-commerce ficam protegidos?",
    a: "Operação certificada PCI-DSS, criptografia em trânsito e em repouso, contrato com cláusulas claras de LGPD. Nada do seu dado vira insumo de produto, nunca.",
  },
];

/* ===========================================================
   Cálculo do diagnóstico
   =========================================================== */

function calculateScores(a: Answers) {
  // Sub-nota Custo
  let custo = 100;
  if (a.taxa > 3) custo -= 20;
  if (a.taxa > 4) custo -= 15;
  if (a.antecipacao === "Sim, sempre") custo -= 15;
  else if (a.antecipacao === "Às vezes") custo -= 8;

  // Sub-nota Proteção
  let protecao = 100;
  if (a.chargeback === "Nunca calculei") protecao -= 25;
  else if (a.chargeback === "Entre 0,5% e 1%") protecao -= 20;
  else if (a.chargeback === "Mais de 1%") protecao -= 40;
  if (a.vendaPerdida === "Sim, acontece com frequência") protecao -= 20;
  else if (a.vendaPerdida === "Raramente") protecao -= 10;

  // Sub-nota Resiliência
  let resiliencia = 100;
  if (a.recusa === "A venda é perdida") resiliencia -= 40;
  else if (a.recusa === "Não sei ao certo") resiliencia -= 25;
  else if (a.recusa === "Tentamos de novo na mesma adquirente") resiliencia -= 15;

  custo = Math.max(0, Math.min(100, custo));
  protecao = Math.max(0, Math.min(100, protecao));
  resiliencia = Math.max(0, Math.min(100, resiliencia));

  const geral = Math.round(custo * 0.35 + protecao * 0.35 + resiliencia * 0.3);

  // Perda mensal estimada
  let base = 0;
  switch (a.faturamento) {
    case "Até R$ 100 mil": base = 800; break;
    case "R$ 100 mil – R$ 300 mil": base = 2400; break;
    case "R$ 300 mil – R$ 1 milhão": base = 6500; break;
    case "Acima de R$ 1 milhão": base = 18000; break;
  }

  let mult = 1.0;
  if (geral < 40) mult = 1.8;
  else if (geral < 60) mult = 1.3;

  const perda = Math.round((base * mult) / 100) * 100;

  return { custo, protecao, resiliencia, geral, perda };
}

function getLetter(score: number): { letter: string; bg: string } {
  if (score >= 80) return { letter: "A", bg: "#f72662" };
  if (score >= 60) return { letter: "B", bg: "#e87c2e" };
  if (score >= 40) return { letter: "C", bg: "#c9a227" };
  if (score >= 20) return { letter: "D", bg: "#c0392b" };
  return { letter: "F", bg: "#c0392b" };
}

function getDiagnosticLine(score: number): string {
  if (score >= 80)
    return "Sua operação de pagamentos está acima da média do mercado. Mas ainda tem margem.";
  if (score >= 60)
    return "Você está no caminho certo, mas tem pelo menos um ponto crítico que está custando caro.";
  if (score >= 40)
    return "Seu e-commerce está deixando dinheiro na mesa em pelo menos dois pontos que dá pra resolver.";
  return "Sua operação tem vulnerabilidades sérias. Cada mês que passa tem custo real.";
}

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/* ===========================================================
   Faixa diagonal de assinatura — elemento estrutural da marca
   =========================================================== */

function SignatureStripe({
  intensity = "soft",
  position = "top",
}: {
  intensity?: "soft" | "strong";
  position?: "top" | "bottom";
}) {
  const gradient =
    intensity === "strong"
      ? "linear-gradient(115deg, #f72662 0%, #f72662 32%, rgba(247,38,98,0.55) 55%, rgba(247,38,98,0) 88%)"
      : "linear-gradient(115deg, #f72662 0%, rgba(247,38,98,0.55) 30%, rgba(247,38,98,0.18) 55%, rgba(247,38,98,0) 85%)";

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-0 right-0 overflow-hidden"
      style={{
        top: position === "top" ? "0" : "auto",
        bottom: position === "bottom" ? "0" : "auto",
        height: position === "top" ? "100%" : "100%",
      }}
    >
      <div
        className="absolute"
        style={{
          left: "-10%",
          right: "-10%",
          top: position === "top" ? "18%" : "auto",
          bottom: position === "bottom" ? "18%" : "auto",
          height: "120px",
          background: gradient,
          transform: "rotate(-8deg)",
          transformOrigin: "left center",
        }}
      />
    </div>
  );
}

/* ===========================================================
   Componente principal — landing page completa
   =========================================================== */

export default function Page() {
  type Screen = "questions" | "loading" | "result";

  const [screen, setScreen] = useState<Screen>("questions");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({
    faturamento: "",
    taxa: 2.4,
    antecipacao: "",
    recusa: "",
    chargeback: "",
    vendaPerdida: "",
  });
  const [loadingMsg, setLoadingMsg] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [phone, setPhone] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [barsAnimated, setBarsAnimated] = useState(false);

  const current = QUESTIONS[step];
  const progress = ((step + (isAnswered(current, answers) ? 1 : 0)) / QUESTIONS.length) * 100;

  const scores = useMemo(() => calculateScores(answers), [answers]);
  const letterBadge = getLetter(scores.geral);
  const diagnosticLine = getDiagnosticLine(scores.geral);

  /* --------- Animação da tela de carregamento --------- */
  useEffect(() => {
    if (screen !== "loading") return;
    setLoadingMsg(0);
    setLoadingProgress(0);

    const totalMs = 2800;
    const tickMs = 40;
    const increments = totalMs / tickMs;
    let tick = 0;

    const interval = setInterval(() => {
      tick += 1;
      setLoadingProgress(Math.min(100, (tick / increments) * 100));
      if (tick >= increments) {
        clearInterval(interval);
        setScreen("result");
      }
    }, tickMs);

    const msgIntervals = [0, 900, 1800].map((ms, idx) =>
      setTimeout(() => setLoadingMsg(idx), ms)
    );

    return () => {
      clearInterval(interval);
      msgIntervals.forEach((id) => clearTimeout(id));
    };
  }, [screen]);

  /* --------- Animação das barras de sub-nota ao entrar no resultado --------- */
  useEffect(() => {
    if (screen === "result") {
      setBarsAnimated(false);
      const t = setTimeout(() => setBarsAnimated(true), 120);
      return () => clearTimeout(t);
    }
  }, [screen]);

  function setAnswer(key: QuestionKey, value: string | number) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  }

  function advance() {
    if (step < QUESTIONS.length - 1) {
      setStep((s) => s + 1);
    } else {
      setScreen("loading");
    }
  }

  function reset() {
    setScreen("questions");
    setStep(0);
    setAnswers({
      faturamento: "",
      taxa: 2.4,
      antecipacao: "",
      recusa: "",
      chargeback: "",
      vendaPerdida: "",
    });
    setPhone("");
    setSubmitted(false);
    scrollToSection("diagnostico");
  }

  function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    if (phone.replace(/\D/g, "").length < 10) return;
    setSubmitted(true);
  }

  return (
    <main className="bg-bg text-white min-h-screen overflow-x-hidden">
      {/* ============================================================
          SEÇÃO 1 — HERO
          ============================================================ */}
      <section
        className="relative w-full min-h-screen flex items-center"
        style={{ minHeight: "100vh" }}
      >
        <SignatureStripe intensity="strong" position="top" />

        <div className="relative z-10 w-full max-w-6xl mx-auto px-6 md:px-10 py-24">
          <div className="text-[11px] tracking-[0.28em] font-semibold text-accent mb-8">
            DIAGNÓSTICO GRATUITO · RESULTADO NA HORA
          </div>

          <h1
            className="font-black text-white text-[44px] leading-[1.02] md:text-[78px] md:leading-[0.98] headline-spacing max-w-5xl"
            style={{ fontWeight: 900 }}
          >
            Seu e-commerce está
            <br />
            pagando mais do que
            <br />
            deveria.
          </h1>

          <p className="mt-8 text-lg md:text-xl text-muted max-w-2xl leading-relaxed">
            Descubra em 60 segundos onde você está perdendo dinheiro nos
            pagamentos — e quanto isso representa por mês.
          </p>

          <div className="mt-12 flex items-center gap-6">
            <button
              onClick={() => scrollToSection("diagnostico")}
              className="bg-accent text-white px-9 py-4 text-sm md:text-base font-bold uppercase tracking-wider transition-colors duration-150 hover:bg-[#d81e54]"
              style={{ borderRadius: "2px" }}
            >
              Iniciar diagnóstico
            </button>

            <div className="hidden md:flex items-center gap-2 text-xs text-muted tracking-wider">
              <span className="w-8 h-px bg-border" />
              6 PERGUNTAS · 60 SEGUNDOS
            </div>
          </div>

          {/* Marca discreta no topo */}
          <div className="absolute top-10 left-6 md:left-10 flex items-center gap-3">
            <span
              className="block w-2 h-2 bg-accent"
              style={{ transform: "rotate(45deg)" }}
            />
            <span className="text-sm font-bold tracking-wider">REBORN</span>
          </div>

          {/* Marca da diagonal indicando rolagem */}
          <div className="absolute bottom-10 left-6 md:left-10 text-[10px] tracking-[0.3em] text-muted">
            ROLE PARA INICIAR ↓
          </div>
        </div>
      </section>

      {/* ============================================================
          SEÇÃO 2 — DIAGNÓSTICO INTERATIVO
          ============================================================ */}
      <section id="diagnostico" className="relative w-full bg-bg">
        {/* Barra de progresso topo */}
        <div className="sticky top-0 z-20 w-full h-[2px] bg-[#0f0d12]">
          <div
            className="h-full bg-accent transition-all duration-500 ease-out"
            style={{
              width:
                screen === "questions"
                  ? `${progress}%`
                  : screen === "loading"
                  ? `${Math.max(progress, loadingProgress)}%`
                  : "100%",
            }}
          />
        </div>

        <div className="max-w-3xl mx-auto px-6 md:px-10 py-20 md:py-28 min-h-[80vh] flex flex-col justify-center">
          {screen === "questions" && (
            <div key={`q-${step}`} className="fade-in">
              <div className="text-[11px] tracking-[0.28em] font-semibold text-muted mb-6">
                RAIO-X DE PAGAMENTOS
              </div>

              <h2
                className="font-bold text-white text-3xl md:text-[42px] leading-[1.1] mb-10 headline-spacing"
                style={{ fontWeight: 700 }}
              >
                {current.title}
              </h2>

              {current.type === "options" && (
                <div className="space-y-3">
                  {current.options.map((opt) => {
                    const selected = (answers[current.key] as string) === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswer(current.key, opt)}
                        className={[
                          "w-full text-left px-5 py-4 text-base md:text-lg transition-colors duration-150 border",
                          selected
                            ? "border-accent bg-[#2a0f1a] text-white"
                            : "border-border bg-transparent text-white hover:border-[#46414f]",
                        ].join(" ")}
                        style={{ borderRadius: "2px" }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {current.type === "slider" && (
                <div className="mt-2">
                  <div className="flex items-baseline gap-3 mb-2">
                    <span className="text-xs tracking-[0.22em] text-muted uppercase">
                      Você paga aprox.
                    </span>
                  </div>
                  <div
                    className="font-black text-accent text-6xl md:text-7xl mb-6 leading-none"
                    style={{ fontWeight: 900 }}
                  >
                    {(answers.taxa as number).toFixed(1).replace(".", ",")}%
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={0.1}
                    value={answers.taxa}
                    onChange={(e) => setAnswer("taxa", parseFloat(e.target.value))}
                    className="reborn-slider"
                  />
                  <div className="flex justify-between text-xs text-muted mt-3 tracking-wider">
                    <span>0%</span>
                    <span>3%</span>
                    <span>6%</span>
                  </div>
                </div>
              )}

              <div className="mt-10 flex items-center justify-between">
                <button
                  onClick={() => step > 0 && setStep(step - 1)}
                  disabled={step === 0}
                  className={[
                    "text-xs tracking-[0.22em] uppercase transition-opacity",
                    step === 0
                      ? "opacity-30 cursor-not-allowed"
                      : "text-muted hover:text-white",
                  ].join(" ")}
                >
                  ← Voltar
                </button>

                <button
                  onClick={advance}
                  disabled={!isAnswered(current, answers)}
                  className={[
                    "px-8 py-4 text-sm font-bold uppercase tracking-wider transition-all duration-150",
                    isAnswered(current, answers)
                      ? "bg-accent text-white hover:bg-[#d81e54]"
                      : "bg-[#26222c] text-[#5a565f] cursor-not-allowed",
                  ].join(" ")}
                  style={{ borderRadius: "2px" }}
                >
                  {step === QUESTIONS.length - 1
                    ? "Ver meu diagnóstico"
                    : "Continuar"}
                </button>
              </div>
            </div>
          )}

          {screen === "loading" && <LoadingScreen msgIdx={loadingMsg} progress={loadingProgress} />}

          {screen === "result" && (
            <ResultScreen
              scores={scores}
              diagnosticLine={diagnosticLine}
              letterBadge={letterBadge}
              barsAnimated={barsAnimated}
              phone={phone}
              setPhone={setPhone}
              submitted={submitted}
              onSubmit={handleSubmitLead}
              onReset={reset}
            />
          )}
        </div>
      </section>

      {/* ============================================================
          SEÇÃO 3 — PROVA SOCIAL
          ============================================================ */}
      <section className="border-t border-border">
        <div className="max-w-6xl mx-auto px-6 md:px-10 py-24">
          <div className="max-w-3xl mb-14">
            <h2
              className="font-black text-white text-4xl md:text-5xl leading-tight headline-spacing"
              style={{ fontWeight: 900 }}
            >
              Quem já passou por isso
            </h2>
            <p className="mt-4 text-muted text-lg">
              E-commerces que descobriram onde estavam perdendo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="bg-surface border border-border p-7 flex flex-col"
                style={{ borderRadius: "2px" }}
              >
                <div className="flex items-center gap-3 mb-5">
                  <div
                    className="w-10 h-10 bg-accent flex items-center justify-center font-bold text-sm tracking-wider"
                    style={{ borderRadius: "2px" }}
                  >
                    {t.initials}
                  </div>
                  <div className="leading-tight">
                    <div className="text-sm font-semibold">{t.name}</div>
                  </div>
                </div>
                <p className="text-white text-[15px] leading-relaxed mb-5 flex-1">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <div className="text-xs text-muted tracking-wide border-t border-border pt-4">
                  {t.role}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          SEÇÃO 4 — O QUE É A REBORN
          ============================================================ */}
      <section className="border-t border-border">
        <div className="max-w-6xl mx-auto px-6 md:px-10 py-24 grid grid-cols-1 md:grid-cols-2 gap-16">
          <div>
            <div className="text-[11px] tracking-[0.28em] font-semibold text-accent mb-6">
              SOBRE A REBORN
            </div>
            <h2
              className="font-black text-white text-3xl md:text-[40px] leading-[1.08] mb-8 headline-spacing"
              style={{ fontWeight: 900 }}
            >
              Orquestração de pagamentos feita por quem vende, pra quem vende.
            </h2>
            <div className="space-y-5 text-[17px] leading-relaxed text-white/90">
              <p>
                A Reborn nasceu dentro de e-commerce. A gente sabe o que é
                acordar e ver a taxa de aprovação caindo 6 pontos sem motivo
                claro, e ninguém da adquirente atendendo o telefone.
              </p>
              <p>
                Nossa plataforma conecta múltiplas adquirentes em uma camada só.
                Cada transação vai pra adquirente que melhor combina com aquele
                ticket, aquele BIN, aquele horário, aquele risco. Quando uma
                cai, a próxima assume em segundos.
              </p>
              <p>
                Não vendemos sonho de fintech. Vendemos taxa de aprovação,
                redução de chargeback e custo real menor — medidos no seu
                relatório de vendas.
              </p>
            </div>
            <div className="mt-10">
              <a
                href="#cta-final"
                className="inline-block border border-accent text-accent px-7 py-4 text-sm font-bold uppercase tracking-wider hover:bg-accent hover:text-white transition-colors duration-150"
                style={{ borderRadius: "2px" }}
              >
                Falar com um especialista
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 md:pt-10">
            {[
              { value: "R$ 2,1 bi", label: "em transações orquestradas em 2025" },
              { value: "98,7%", label: "de uptime da camada de orquestração" },
              { value: "47", label: "e-commerces médios e grandes ativos hoje" },
            ].map((stat) => (
              <div key={stat.value} className="border-l-2 border-accent pl-6">
                <div
                  className="font-black text-white text-5xl md:text-6xl leading-none"
                  style={{ fontWeight: 900 }}
                >
                  {stat.value}
                </div>
                <div className="mt-3 text-muted text-sm tracking-wide max-w-xs">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          SEÇÃO 5 — FAQ
          ============================================================ */}
      <section className="border-t border-border">
        <div className="max-w-3xl mx-auto px-6 md:px-10 py-24">
          <div className="text-[11px] tracking-[0.28em] font-semibold text-muted mb-6">
            PERGUNTAS QUE VOCÊ TEM ANTES DE DEIXAR O WHATSAPP
          </div>
          <h2
            className="font-black text-white text-3xl md:text-[40px] leading-[1.08] mb-12 headline-spacing"
            style={{ fontWeight: 900 }}
          >
            Respostas diretas, sem rodeio.
          </h2>

          <div className="space-y-3">
            {FAQ.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={[
                    "border border-border transition-colors",
                    open ? "bg-surface" : "bg-transparent",
                  ].join(" ")}
                  style={{ borderRadius: "2px" }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="w-full text-left px-5 py-5 flex items-center justify-between gap-6"
                  >
                    <span className="text-base md:text-lg font-semibold">
                      {item.q}
                    </span>
                    <span
                      className={[
                        "shrink-0 w-6 h-6 flex items-center justify-center text-accent transition-transform duration-200",
                        open ? "rotate-45" : "rotate-0",
                      ].join(" ")}
                      aria-hidden
                    >
                      <PlusIcon />
                    </span>
                  </button>
                  {open && (
                    <div className="px-5 pb-6 -mt-1 text-muted text-[15px] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ============================================================
          SEÇÃO 6 — CTA FINAL
          ============================================================ */}
      <section id="cta-final" className="relative border-t border-border">
        <SignatureStripe intensity="strong" position="top" />

        <div className="relative z-10 max-w-4xl mx-auto px-6 md:px-10 py-28 text-center">
          <h2
            className="font-black text-white text-4xl md:text-[58px] leading-[1.05] headline-spacing"
            style={{ fontWeight: 900 }}
          >
            Quanto você está deixando
            <br />
            na mesa todo mês?
          </h2>
          <p className="mt-6 text-lg md:text-xl text-muted">
            Leva 60 segundos pra descobrir.
          </p>
          <div className="mt-12">
            <button
              onClick={() => {
                reset();
              }}
              className="bg-accent text-white px-10 py-5 text-base font-bold uppercase tracking-wider hover:bg-[#d81e54] transition-colors duration-150"
              style={{ borderRadius: "2px" }}
            >
              Fazer meu diagnóstico
            </button>
          </div>
        </div>
      </section>

      {/* ============================================================
          RODAPÉ
          ============================================================ */}
      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-6 md:px-10 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="block w-2 h-2 bg-accent"
              style={{ transform: "rotate(45deg)" }}
            />
            <span className="text-sm font-bold tracking-wider">REBORN</span>
            <span className="text-xs text-muted tracking-wider ml-2">
              rebornpay.io
            </span>
          </div>
          <div className="text-xs text-muted tracking-wider">
            © 2026 Reborn · Feito por quem vende, pra quem vende
          </div>
        </div>
      </footer>
    </main>
  );
}

/* ===========================================================
   Sub-componentes auxiliares
   =========================================================== */

function isAnswered(q: Question, a: Answers): boolean {
  if (q.type === "slider") return true;
  return Boolean(a[q.key]);
}

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="7" y1="1" x2="7" y2="13" />
      <line x1="1" y1="7" x2="13" y2="7" />
    </svg>
  );
}

function LoadingScreen({ msgIdx, progress }: { msgIdx: number; progress: number }) {
  return (
    <div className="fade-in flex flex-col items-center text-center py-20">
      <div className="text-[11px] tracking-[0.28em] font-semibold text-muted mb-8">
        PROCESSANDO
      </div>

      <div
        className="font-bold text-2xl md:text-3xl text-white max-w-md min-h-[3em] flex items-center justify-center"
        key={msgIdx}
      >
        <span className="loading-fade">{LOADING_MESSAGES[msgIdx]}</span>
      </div>

      <div className="mt-12 w-full max-w-md h-[2px] bg-border">
        <div
          className="h-full bg-accent transition-all duration-100 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

type Scores = ReturnType<typeof calculateScores>;

function ResultScreen({
  scores,
  diagnosticLine,
  letterBadge,
  barsAnimated,
  phone,
  setPhone,
  submitted,
  onSubmit,
  onReset,
}: {
  scores: Scores;
  diagnosticLine: string;
  letterBadge: { letter: string; bg: string };
  barsAnimated: boolean;
  phone: string;
  setPhone: (v: string) => void;
  submitted: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onReset: () => void;
}) {
  return (
    <div className="fade-in">
      {/* Card de resultado — pensado pra caber em screenshot vertical */}
      <div
        className="border border-border bg-[#1a181e] relative overflow-hidden"
        style={{ borderRadius: "2px" }}
      >
        {/* Bloco 1 — Nota principal */}
        <div className="px-7 md:px-10 pt-10 pb-8 border-b border-border text-center">
          <div className="text-[11px] tracking-[0.32em] font-semibold text-muted mb-6">
            DIAGNÓSTICO CONCLUÍDO
          </div>

          <div className="flex items-center justify-center gap-5 mb-5">
            <div
              className="font-black text-white leading-none"
              style={{ fontSize: "clamp(96px, 14vw, 140px)", fontWeight: 900 }}
            >
              {scores.geral}
            </div>
            <div
              className="font-black text-white flex items-center justify-center"
              style={{
                background: letterBadge.bg,
                width: "clamp(64px, 9vw, 92px)",
                height: "clamp(64px, 9vw, 92px)",
                fontSize: "clamp(40px, 6vw, 56px)",
                borderRadius: "2px",
                fontWeight: 900,
              }}
            >
              {letterBadge.letter}
            </div>
          </div>

          <p className="text-white text-[15px] md:text-base max-w-xl mx-auto leading-relaxed">
            {diagnosticLine}
          </p>
        </div>

        {/* Bloco 2 — Três sub-notas */}
        <div className="grid grid-cols-1 md:grid-cols-3 border-b border-border">
          {[
            { label: "CUSTO", value: scores.custo },
            { label: "PROTEÇÃO", value: scores.protecao },
            { label: "RESILIÊNCIA", value: scores.resiliencia },
          ].map((sub, idx) => (
            <div
              key={sub.label}
              className={[
                "px-6 md:px-7 py-6",
                idx > 0 ? "md:border-l border-border" : "",
                idx > 0 ? "border-t md:border-t-0" : "",
              ].join(" ")}
            >
              <div className="text-[10px] tracking-[0.3em] font-semibold text-muted mb-3">
                {sub.label}
              </div>
              <div
                className="font-bold text-white text-3xl mb-3 leading-none"
                style={{ fontWeight: 700 }}
              >
                {sub.value}
              </div>
              <div className="h-[3px] w-full bg-border overflow-hidden">
                <div
                  className="h-full bg-accent transition-all ease-out"
                  style={{
                    width: barsAnimated ? `${sub.value}%` : "0%",
                    transitionDuration: "800ms",
                    transitionDelay: `${idx * 100}ms`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Bloco 3 — Impacto em rosa (o soco) */}
        <div className="relative overflow-hidden bg-accent">
          {/* Faixa diagonal de assinatura sobre o bloco */}
          <div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(115deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.06) 30%, transparent 65%)",
            }}
          />
          <div
            aria-hidden
            className="absolute pointer-events-none"
            style={{
              left: "-10%",
              right: "-10%",
              top: "25%",
              height: "60px",
              background:
                "linear-gradient(115deg, rgba(20,12,16,0.45) 0%, rgba(20,12,16,0.18) 40%, transparent 75%)",
              transform: "rotate(-7deg)",
            }}
          />
          <div className="relative z-10 px-7 md:px-10 py-8 text-center">
            <div className="text-[11px] tracking-[0.28em] font-semibold text-white/85 mb-3">
              E-COMMERCES DO SEU PORTE PERDEM EM MÉDIA
            </div>
            <div
              className="font-black text-white leading-none mb-3"
              style={{
                fontSize: "clamp(40px, 7vw, 64px)",
                fontWeight: 900,
              }}
            >
              R$ {formatBRL(scores.perda)}
              <span className="font-bold text-white/85 text-xl md:text-2xl ml-2">
                / mês
              </span>
            </div>
            <p className="text-white/85 text-sm md:text-base max-w-md mx-auto">
              com recusas evitáveis e chargebacks que não deveriam acontecer.
            </p>
          </div>
        </div>

        {/* Bloco 4 — Pedágio de lead */}
        <div className="px-7 md:px-10 py-8 bg-surface border-t border-border">
          {!submitted ? (
            <>
              <h3 className="font-bold text-white text-xl md:text-2xl leading-snug max-w-md">
                Quer saber exatamente onde seu e-commerce está perdendo?
              </h3>
              <p className="text-muted text-sm mt-2 max-w-md">
                Mando o diagnóstico completo com os 3 pontos críticos direto no
                seu WhatsApp.
              </p>

              <form
                onSubmit={onSubmit}
                className="mt-5 flex flex-col md:flex-row gap-3"
              >
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="(11) 99999-9999"
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  className="flex-1 bg-[#15131a] border border-border px-4 py-3.5 text-white placeholder:text-[#5a565f] outline-none focus:border-accent transition-colors"
                  style={{ borderRadius: "2px" }}
                />
                <button
                  type="submit"
                  className="bg-accent text-white px-7 py-3.5 text-sm font-bold uppercase tracking-wider hover:bg-[#d81e54] transition-colors duration-150"
                  style={{ borderRadius: "2px" }}
                >
                  Receber agora
                </button>
              </form>
            </>
          ) : (
            <div className="py-4">
              <div className="text-[11px] tracking-[0.28em] font-semibold text-accent mb-3">
                CONFIRMADO
              </div>
              <h3 className="font-bold text-white text-2xl md:text-3xl">
                Perfeito. Te mando hoje.
              </h3>
              <p className="text-muted text-sm mt-2 max-w-md">
                Vou enviar o diagnóstico completo no número que você passou nas
                próximas horas.
              </p>
            </div>
          )}
        </div>

        {/* Rodapé do card */}
        <div className="px-7 md:px-10 py-5 border-t border-border flex items-center justify-between text-xs text-muted">
          <div className="flex items-center gap-2">
            <span
              className="block w-2 h-2 bg-accent"
              style={{ transform: "rotate(45deg)" }}
            />
            <span className="font-bold tracking-wider text-white">REBORN</span>
            <span className="tracking-wider ml-2">rebornpay.io</span>
          </div>
          <div className="tracking-wider hidden md:block">
            RAIO-X DE PAGAMENTOS
          </div>
        </div>
      </div>

      {/* Refazer */}
      <div className="mt-8 text-center">
        <button
          onClick={onReset}
          className="text-xs tracking-[0.22em] uppercase text-muted hover:text-white transition-colors"
        >
          ← Refazer diagnóstico
        </button>
      </div>
    </div>
  );
}

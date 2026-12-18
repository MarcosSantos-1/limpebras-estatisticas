# Plano do projeto — ESTATÍSTICA (Limpebras)

Data: 14/12/2026. Base: `index.html` (protótipo com dados oficiais extraídos do sistema Django "ESTATÍSTICA" em 07/12/2026) e `assets/`.

## 1. O que o sistema faz

É um controle diário de presença e situação dos colaboradores de cada lote, com aprovação em etapas.

**Fluxo principal**

1. O **Orientador** preenche o dia do seu lote (presença, falta, atestado, folga etc.).
2. O **Encarregado** aprova ou devolve. Não pode aprovar o que ele mesmo enviou.
3. O **RH** confere e finaliza. Pode devolver ou reabrir.

Lote sem encarregado vai para o **Coordenador responsável**. A competência vai do dia 21 ao dia 20.

**Perfis**

| Perfil | Usuários | Faz |
|---|---|---|
| Orientador | 36 | Lança o dia, vê a equipe e o histórico, recebe comunicados |
| Encarregado | 8 | Aprova, pede reembolso |
| Coordenador | 2 | Aprova reembolso e lotes sem encarregado; consulta o resto |
| Gerência | 1 | Só consulta e observações |
| RH | 8 | Finaliza, cadastros, férias, importação, relatórios, auditoria, configuração |

> Atenção: quem mais usa o celular em campo é o **Orientador** (36), não só o Encarregado (8). O PWA precisa atender os dois.

**Outros módulos**

- Alertas: folga trabalhada, feriado trabalhado, sequência de medidas disciplinares, 3 faltas seguidas (acompanhamento de abandono).
- Reembolsos: Encarregado solicita → Coordenador aprova → RH calcula e finaliza.
- Comunicados com anexos, hierarquia de envio e confirmação de leitura.
- Importação de Excel/PDF preenchidos e leitura automática de papel digitalizado (usa IA; em produção exige chave de API paga).
- Cadastros: colaboradores, lotes, usuários, férias, afastamentos, atestados (sem CID), feriados, substitutos, códigos.

**Volume atual:** 1.264 colaboradores, 32 lotes, 8 unidades, 344 férias, 50 afastamentos, 26 feriados, 15 códigos de situação. O arquivo traz cadastro, mas nenhum lançamento diário.

## 2. Pontos encontrados nos dados e no protótipo

- **131 colaboradores sem lote.** O RH precisa dizer se é esperado.
- **3 lotes sem encarregado.**
- **Escalas em texto livre**, com dezenas de grafias. Normalizar na importação.
- **Segurança:** o `index.html` contém dados reais de funcionários (inclusive afastamentos) e uma senha única de demonstração para todos. Não publicar em nenhum site e não enviar ao Git. Pela LGPD, tratar como dado sensível.
- O protótipo tem um autoteste de regras embutido. Ele vira a nossa suíte de testes.

## 3. Arquitetura recomendada

| Camada | Escolha | Motivo |
|---|---|---|
| Web | Next.js + TypeScript + Tailwind v4, visual do protótipo | Seu padrão; o RH já conhece o visual |
| API | Node + Fastify + Zod + Drizzle | Regras, permissões e auditoria ficam no servidor |
| Banco | Neon Postgres, região São Paulo (`aws-sa-east-1`) | Já criado; conferir a região |
| Login | Better Auth com matrícula + senha, no próprio Postgres | O acesso é por matrícula e código de ativação, sem e-mail |
| Arquivos | Cloudflare R2 (só na fase de comunicados) | Anexos fora do banco |
| Hospedagem | Fly.io, região `gru`, para web e API | Um lugar só, perto do banco |

**Sobre a hospedagem do front**

- **Vercel Hobby: não usar.** O plano é só para uso não comercial ([regras](https://vercel.com/docs/limits/fair-use-guidelines)).
- **Netlify Free:** permite uso comercial, mas tem teto de 300 créditos por mês; ao estourar, o site pausa. Deploy de produção consome 15 créditos. É a alternativa se o custo precisar ser zero no front.
- **Fly.io:** não tem plano gratuito para contar. Estimativa para duas máquinas pequenas em São Paulo: US$ 5 a 15 por mês (confirmar em [fly.io/pricing](https://fly.io/pricing/)).
- **Firebase:** não recomendo. Seria um segundo lugar para usuários e dados.

**Neon Free** ([limites](https://neon.com/docs/introduction/free-plan)): 1 GB por projeto e 100 CU-hora por mês. Serve para desenvolver e para o piloto. Antes de produção, decidir plano e rotina de backup.

**Estrutura (monorepo pnpm)**

```
apps/web          Next.js (painel e PWA)
apps/api          Fastify
packages/domain   regras puras e testes
packages/db       schema, migrações e importador
```

## 4. Interface

- **Mesmo visual do protótipo `index.html`** (decidido em 18/12/2026), que o RH já conhece: faixa azul no topo com o logotipo em placa branca, abas, cartões, indicadores, tira de dias e grade do mês. As classes do protótipo estão em `apps/web/app/globals.css`.
- Computador: topo com abas, como no protótipo. Celular: topo compacto e barra de navegação embaixo (até 5 itens; o resto em "Mais").
- Seleções, datas e horas usam o controle do próprio aparelho, como no protótipo.
- App instalável (PWA) para orientadores e encarregados: convite de instalação na tela inicial (Android instala direto; iPhone pelo Compartilhar → Adicionar à Tela de Início).
- Ícones do PWA gerados a partir de `assets/appLogo.png`; logotipo do topo em `apps/web/public/logotipo.png`.

**Nome:** ESTATÍSTICA (decidido em 14/12/2026).

## 5. Fases

| Fase | Entrega | Pronto quando |
|---|---|---|
| 0. Fundação | Git privado, monorepo, tema, layout com navegação, PWA instalável | Abre no celular e no desktop |
| 1. Base | Schema, importação dos dados, login, permissões, cadastros | Os 55 usuários entram e veem só o que podem |
| 2. Núcleo | Lançamento diário **com funcionamento sem sinal**, aprovação, devolução, alertas, auditoria | Um lote roda o ciclo completo, inclusive offline |
| Piloto | 1 ou 2 lotes reais em paralelo ao processo atual | RH valida uma competência ou parte dela |
| 3. RH | Painéis, fechamento, acompanhamentos, relatórios Excel/PDF | RH fecha a competência pelo sistema |
| 4. Complementos | Reembolsos, comunicados, importação de planilha/PDF | |
| 5. Opcionais | Leitura automática de papel, notificações push | |

## 6. Funcionamento sem sinal (requisito)

Orientador e Encarregado têm celular da empresa e trabalham com sinal ruim.

- A tela abre sem sinal; o lançamento é salvo no aparelho e enviado depois.
- Cada envio leva um identificador criado no celular: reenviar não duplica.
- O primeiro acesso (login e download da equipe) precisa de sinal.
- O iPhone não envia com o app fechado; o envio ocorre ao abrir. Instalar na tela inicial.
- A definir na fase 2: o que fazer quando o dia mudou no servidor enquanto o aparelho estava sem sinal.

## 7. Perguntas para o RH

1. O sistema antigo (feito em Django) continua em uso? Quem cuida dele? De onde virão admissões, demissões e férias depois da carga inicial?
2. Reembolso é de quê, exatamente, e como o valor é calculado?
3. Os 131 colaboradores sem lote são esperados?
4. A leitura automática de papel é necessária? Ela tem custo por uso e envia a imagem a um serviço externo.
5. Quem paga e é dono das contas (Neon, Fly, GitHub)? Recomendo contas da empresa, não pessoais.

## 8. Situação em 14/12/2026

No ar, com os dados oficiais: https://limpebras-estatistica.fly.dev

**Feito:** login por matrícula e código de ativação, os cinco perfis, lançamento com alertas, aprovação, conferência do RH, uso sem sinal (preencher e aprovar), cadastros, férias, feriados, substitutos, reembolsos, comunicados com anexos (R2), importação de planilhas e de relatório em Excel/PDF, relatórios, Excel/PDF, auditoria e notificações.

**Fora:** leitura automática de papel digitalizado (precisa de chave paga da API do Claude e de decisão do RH, pois envia nomes a um serviço externo). A conferência manual do PDF está disponível. Notificações push.

**Pontos para o RH, achados nos dados**

- 4 lotes têm a mesma pessoa como orientador e encarregado (CV-25, JT-22, MG-2, ST-18). Como não há autoaprovação, o dia enviado fica parado. É preciso definir outro encarregado.
- 131 colaboradores sem lote não entram na estatística.

**Dados:** cadastros guardados como documentos JSON (tabela `registros`); senhas, sessões, auditoria e notificações em tabelas próprias. Produção usa o branch `production` do Neon; a máquina local usa o branch `dev`.

## 9. Operação

```
pnpm dev                 # web :3000, API :3001 (branch dev)
pnpm test
pnpm db:acessos 123      # novo código para a matrícula 123
fly deploy . -c fly.api.toml --ha=false
fly deploy . -c fly.web.toml --ha=false
```

Os códigos iniciais de produção estão em `acessos-iniciais.csv` (fora do Git). O usuário 999999 é o acesso de implantação: bloquear quando o RH assumir.

# ULTIMATE FOOTBALL 3D (UF3D)
"Sinta a emoção de cada partida!"

## Como executar
**No computador:** descompacte e abra `index.html` no Chrome. Não precisa instalar nada.
(Se o navegador bloquear algo, rode na pasta `python3 -m http.server 8000` e abra http://localhost:8000.)

**No Android:**
1. Publique a pasta em qualquer hospedagem HTTPS (GitHub Pages, Netlify).
2. Abra o endereço no Chrome do celular.
3. Menu ⋮ → "Adicionar à tela inicial" / "Instalar app". O ícone UF3D aparece, abre em tela cheia e funciona offline.

**APK:** este projeto não inclui APK. Para gerar um, use o Capacitor (precisa do Android Studio):
`npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/android`, copie o jogo para `www/`,
`npx cap init UF3D com.exemplo.uf3d --web-dir www && npx cap add android && npx cap open android`.

## Controles
| Toque | Teclado | Ação |
|---|---|---|
| Analógico | WASD / setas | mover |
| PASSE (segurar = profundidade) | J | passe |
| CHUTE (segurar = força) | K | chute |
| LANÇAR | L | passe longo / cruzamento |
| CORRIDA | Shift | correr |
| DESARME (+corrida = carrinho) | I | desarme |
| TROCAR | Q | trocar jogador |
| DRIBLE | Espaço | dribles |
| ❚❚ | Esc / P | pausa |

## Dribles (direção em relação ao corpo do jogador)
- Toque: neutro/frente = Pedalada · esquerda/direita = Corte · trás = Corte seco
- Segurar: neutro = Finta de corpo · frente = Caneta · trás = Giro 360° · lados = Elástico
- Toque duplo: neutro/frente = Chapéu · lados/trás = Mudança rápida de direção

## Estrutura
    index.html         telas e carregamento
    css/style.css      interface
    js/config.js       constantes, ajustes, dificuldade
    js/teams.js        times, formações, escudos, clubes salvos
    js/stadium.js      estádio, gramado, torcida, luzes
    js/player3d.js     modelos 3D e animações
    js/match.js        regras, física da bola, bolas paradas, pênaltis
    js/ai.js           inteligência artificial e goleiros
    js/dribbles.js     os 10 dribles
    js/input.js        controles de toque e teclado
    js/modes.js        carreira, campeonato, copa
    js/ui.js           menus e placar
    js/main.js         renderização, câmera, laço do jogo
    js/audio.js        sons sintetizados
    vendor/            Three.js (licença MIT)

## Limitações conhecidas
- Modelos e animações são simples (bonecos articulados), sem captura de movimento.
- Não há impedimento, substituições, acréscimos nem multiplayer.
- Jogadores e clubes são fictícios.

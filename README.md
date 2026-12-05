# 🐍 Jogo da Cobrinha

Jogo da cobrinha (Snake) clássico feito com **HTML, CSS e JavaScript puros**, que roda direto no navegador. Não tem etapa de build, framework nem dependências.

## Funcionalidades

- **Paleta de cores claras** em tons pastel.
- **Recorde salvo** no navegador (`localStorage`), que continua lá depois de fechar a página.
- **Níveis com mais velocidade:** a cada 5 pontos você sobe de nível e a cobra fica mais rápida.
- **Pausa** pelo teclado ou por toque. O jogo também pausa sozinho quando a aba perde o foco.
- **Celular e tablet:** o tabuleiro se ajusta à largura da tela, e dá para jogar deslizando o dedo ou usando as setas na tela.
- **Controles responsivos:** os comandos entram numa fila, então toques rápidos não se perdem e não dá para virar 180° de uma vez.
- **Vitória:** se a cobra ocupar o tabuleiro inteiro, você vence.
- **Efeitos sonoros** gerados no próprio navegador (Web Audio, sem arquivos de áudio) ao comer, subir de nível, perder e vencer. Dá para silenciar com a tecla `M` ou com o botão 🔊, e a escolha fica salva.
- **Feedback visual:** o placar pulsa ao comer, a borda do tabuleiro brilha ao subir de nível e o tabuleiro treme no fim de jogo. As animações são desligadas se o sistema estiver configurado para reduzir movimento.

## Como jogar

Abra o arquivo `index.html` no navegador.

Se preferir usar um servidor local:

```bash
python3 -m http.server
```

Depois acesse <http://localhost:8000>.

### Controles

| Tecla | Ação |
| --- | --- |
| `←` `↑` `↓` `→` ou `W` `A` `S` `D` | Mover a cobra |
| `Espaço` | Começar / pausar / continuar |
| `P` | Pausar / continuar |
| `Enter` | Começar ou jogar de novo |
| `M` | Ligar / desligar o som |

Em telas de toque:

| Gesto | Ação |
| --- | --- |
| Deslizar no tabuleiro | Mover a cobra |
| Tocar no tabuleiro | Começar / pausar / continuar |
| Setas na tela (`▲` `◀` `▶` `▼`) | Mover a cobra |
| Botão central (`⏯`) | Começar / pausar / continuar |

As setas na tela só aparecem em aparelhos com tela de toque.

### Pontuação e níveis

- Cada comida vale **1 ponto**.
- Nível = `1 + floor(pontos / 5)`.
- O intervalo entre os passos começa em **150 ms** no nível 1, cai **12 ms** por nível e para em **60 ms**.

## Estrutura do projeto

```
.
├── index.html   # Placar, canvas 400×400, overlay de mensagens e setas de toque
├── style.css    # Tema claro da página
├── game.js      # Lógica do jogo (estados, loop, entrada e desenho)
└── LICENSE
```

## Personalização

Os parâmetros ficam em constantes no topo do `game.js`:

| Constante | Padrão | Descrição |
| --- | --- | --- |
| `GRID_SIZE` | `20` | Células por lado do tabuleiro |
| `CELL` | `20` | Tamanho de cada célula, em pixels |
| `POINTS_PER_LEVEL` | `5` | Pontos para subir de nível |
| `BASE_TICK_MS` | `150` | Intervalo entre passos no nível 1 (ms) |
| `TICK_STEP_MS` | `12` | Redução do intervalo por nível (ms) |
| `MIN_TICK_MS` | `60` | Intervalo mínimo (velocidade máxima) |
| `SWIPE_MIN_PX` | `24` | Distância mínima do dedo, em pixels, para contar como deslize |

As cores do tabuleiro, da cobra e da comida ficam no objeto `COLORS`. As cores da página ficam no `style.css`. As notas de cada efeito sonoro ficam no objeto `SOUNDS`, no formato `[frequência em Hz, duração em ms, atraso em ms]`.

A preferência de som fica salva no `localStorage` com a chave `snakeMuted`.

Para zerar o recorde, rode no console do navegador:

```js
localStorage.removeItem('snakeHighScore');
```

## Licença

Distribuído sob a licença MIT. Veja o arquivo [LICENSE](LICENSE).

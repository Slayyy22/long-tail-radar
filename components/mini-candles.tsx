import Svg, { Line, Rect } from 'react-native-svg'
import { colors } from '@/constants/theme'
import type { Candle } from '@/lib/coingecko'

/** Small OHLC chart: green up, red down. Oldest on the left. */
export function MiniCandles({
  candles,
  width = 128,
  height = 52,
  max = 24,
}: {
  candles: Candle[]
  width?: number
  height?: number
  max?: number
}) {
  const data = [...candles].sort((a, b) => a.t - b.t).slice(-max)
  if (data.length < 2) return null
  const hi = Math.max(...data.map((c) => c.h))
  const lo = Math.min(...data.map((c) => c.l))
  const span = hi - lo || hi || 1
  const y = (v: number) => 2 + (1 - (v - lo) / span) * (height - 4)
  const step = width / data.length
  const bw = Math.max(2, step * 0.6)

  return (
    <Svg width={width} height={height} accessibilityLabel={`Price, last ${data.length} candles`}>
      {data.map((c, i) => {
        const up = c.c >= c.o
        const color = up ? colors.accent : colors.danger
        const x = i * step + step / 2
        const top = y(Math.max(c.o, c.c))
        const h = Math.max(1, y(Math.min(c.o, c.c)) - top)
        return [
          <Line
            key={`w${i}`}
            x1={x}
            x2={x}
            y1={y(c.h)}
            y2={y(c.l)}
            stroke={color}
            strokeWidth={1}
            strokeOpacity={0.6}
          />,
          <Rect key={`b${i}`} x={x - bw / 2} y={top} width={bw} height={h} rx={1} fill={color} />,
        ]
      })}
    </Svg>
  )
}

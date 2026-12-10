export type BgMode = 'none' | 'green' | 'white' | 'color'

export interface BgParams {
  mode: BgMode
  color: string // 任意色モードのキー色 #rrggbb
  tolerance: number // 0-100
  feather: number // 0-4 px
  spill: number // 0-100 色かぶり除去の強さ
}

export interface TextLayer {
  text: string
  font: string
  weight: number
  size: number // px（370x320キャンバス基準）
  color: string
  stroke1Color: string
  stroke1Width: number
  stroke2Color: string
  stroke2Width: number
  shadow: boolean
  vertical: boolean
  lineHeight: number // 倍率
  letterSpacing: number // px
  rotation: number // deg
  x: number // 0-1 中心位置
  y: number // 0-1
  autoFit: boolean
}

export interface Project {
  id: string
  name: string
  title: string
  description: string
  mainStickerId?: string
  tabStickerId?: string
  createdAt: number
  updatedAt: number
}

export interface Grid {
  xs: number[] // 縦の分割線（0-1、内側のみ）
  ys: number[] // 横の分割線
}

export interface SourceImage {
  id: string
  projectId: string
  name: string
  blob: Blob // 原本（変更しない）
  width: number
  height: number
  grid: Grid
  createdAt: number
}

export interface Sticker {
  id: string
  projectId: string
  sourceId: string
  order: number
  crop: { x: number; y: number; w: number; h: number } // 原本ピクセル座標
  bg: BgParams
  text: TextLayer | null
  thumb?: Blob // 加工結果のサムネイル（別データとして保持）
  updatedAt: number
}

export interface TextTemplate {
  id: string
  name: string
  style: Omit<TextLayer, 'text' | 'x' | 'y'>
}

export const defaultBg = (): BgParams => ({ mode: 'none', color: '#00ff00', tolerance: 40, feather: 1, spill: 60 })

export const defaultText = (text = 'ありがとう'): TextLayer => ({
  text,
  font: 'M PLUS Rounded 1c',
  weight: 800,
  size: 52,
  color: '#ff6f61',
  stroke1Color: '#ffffff',
  stroke1Width: 8,
  stroke2Color: '#5b3a29',
  stroke2Width: 0,
  shadow: false,
  vertical: false,
  lineHeight: 1.1,
  letterSpacing: 0,
  rotation: 0,
  x: 0.5,
  y: 0.82,
  autoFit: true,
})

export const FONTS = [
  { family: 'M PLUS Rounded 1c', label: 'まるゴシック', weights: [800] },
  { family: 'Zen Maru Gothic', label: 'やさしい丸', weights: [700] },
  { family: 'Dela Gothic One', label: '極太', weights: [400] },
]

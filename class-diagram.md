# Agony of Evolution クラス図

`sketch.js` の構成をクラス図にしたものです。JavaScript のクラスは `Bubble`、`CrackTip` の2つです。ひびのまとまり（`CrackEvent`）と円への衝撃（`Impact`）はクラスではなくオブジェクトリテラルですが、役割が分かるようにクラスとして描いています。グローバルな関数は、役割ごとに `<<module>>` としてまとめました。

```mermaid
classDiagram
    direction LR

    class Sketch {
        <<module>>
        +WW : number = 1000
        +WH : number = 1000
        +S : number
        +agit : number
        +nextCreak : number
        +lastTap : number
        +setup()
        +draw()
        +windowResized()
        +onPointerDown(e)
        +unlockAudio()
        +hash(i, k) number
    }

    class Bubble {
        +x : number
        +y : number
        +R : number
        +impacts : Impact[]
        +hit(px, py, amp, w, sign)
        +heartbeat() number
        +edge(a, R, hb, vi) number
        +jag(a, R, si) number
        +draw(breath)
    }

    class Impact {
        <<object literal>>
        +a : number
        +amp : number
        +w : number
        +age : number
        +ph : number
        +sg : 1 | -1
    }

    class IceLayer {
        <<module>>
        +HOLD : number = 420
        +NB : number = 16
        +events : CrackEvent[]
        +tips : CrackTip[]
        +creakAt(px, py, withShake, big, anchored)
        +scheduleCreak()
        +drawIce()
        +randomScar() number[]
    }

    class CrackEvent {
        <<object literal>>
        +segs : Segment[]
        +tips : number
        +S : number
        +E : number
        +R0 : number
    }

    class Segment {
        <<tuple>>
        x1, y1, x2, y2, frame, widthBucket
    }

    class CrackTip {
        +ev : CrackEvent
        +x : number
        +y : number
        +a : number
        +len : number
        +maxLen : number
        +w : number
        +seed : number
        +cool : number
        +grow(born) boolean
    }

    class Audio {
        <<module>>
        +actx : AudioContext
        +master : GainNode
        +verb : ConvolverNode
        +soundOn : boolean
        +initAudio()
        +setSound(on)
        +creakSound(big, px)
        +makeImpulse(sec) AudioBuffer
        +out(node, px, wet)
    }

    Sketch --> Bubble : 1つ生成して毎フレーム描く
    Sketch --> IceLayer : ひびを起こし、描く
    Sketch --> Audio : タップで音を有効化
    Bubble "1" *-- "0..80" Impact : 衝撃を保持
    IceLayer "1" *-- "*" CrackEvent : 出来事ごとに記録
    IceLayer "1" o-- "*" CrackTip : 伸びている先端
    CrackEvent "1" *-- "*" Segment : 線分（時系列順）
    CrackTip --> CrackEvent : 線分を追加
    CrackTip ..> CrackTip : 枝分かれで生成
    CrackTip ..> Bubble : 縁に触れると hit()
    IceLayer ..> Bubble : ひびの起点で hit()
    IceLayer ..> Audio : creakSound()
```

## 1フレームの流れ

```mermaid
sequenceDiagram
    participant D as draw()
    participant I as IceLayer
    participant T as CrackTip
    participant B as Bubble
    participant A as Audio

    D->>D: 半透明の黒で塗り重ね（残像）
    D->>D: agit を少し減衰
    alt nextCreak に達した
        D->>I: creakAt()
        I->>B: hit()（起点の方向をへこませる）
        I->>A: creakSound()
        I->>I: scheduleCreak()
    end
    D->>I: drawIce()
    loop 伸びている先端
        I->>T: grow()
        T->>T: 線分を CrackEvent に追加／ときどき枝分かれ
        T-->>B: 縁に触れたら hit()
    end
    I->>I: 伸び終えた出来事を、HOLD 経過後に後ろから削る（逆再生）
    I->>I: 線幅ごとに Path2D にまとめて描く
    D->>B: draw()
    B->>B: 200点の輪郭 → 4分割して衝撃のギザギザを乗せる
```

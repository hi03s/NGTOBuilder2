# NGTO Builder 2

[![Static Badge](https://img.shields.io/badge/RTM-1.7.10.46%EF%BD%9E-00cd00)](https://www.curseforge.com/minecraft/mc-mods/realtrainmod/files/all?page=1&pageSize=20&version=1.7.10)
[![Static Badge](https://img.shields.io/badge/KaizPatchX-1.10.4%EF%BD%9E-57b57b)](https://github.com/Kai-Z-JP/KaizPatchX)
[![Static Badge](https://img.shields.io/badge/RTM-2.4.24%EF%BD%9E-46bcff)](https://www.curseforge.com/minecraft/mc-mods/realtrainmod/files/all?page=1&pageSize=20&version=1.12.2)
[![Static Badge](https://img.shields.io/badge/fixRTM-2.0.28%EF%BD%9E-1082c3)](https://github.com/fixrtm/fixRTM)
[![Static Badge](https://img.shields.io/badge/AppleExtended-2.5.3%EF%BD%9E-f4a542)](https://github.com/ringo-1234/AppleExtended)
[![Static Badge](https://img.shields.io/badge/RTMUnofficial-1.0.15%EF%BD%9E-ffb6ca)](https://github.com/325-Sunnygo/RealTrainModUnofficial)

## 概要 / About

NGTOの設置、地形生成、草木や積雪のブラシ編集、ワイヤーモデルの設置を補助するツール集です。<br>
自動車モデルとして収録されています。地面に設置して右クリックで使用します。<br>
<br>
This is a collection of tools for placing NGTO objects and wire models, generating terrain, and editing vegetation and snow with brushes.<br>
It is included as a vehicle model. Place it on the ground and right-click it to use it.

## 注意事項 / Notice

NGTO Builder 2を使用する前に、**必ずワールドデータのバックアップを取ってください**。デバッグ中にワールドデータが破損した事例があります。<br>
このパックの使用によって生じた損害や損失について、作者は一切責任を負いません。<br>
<br>
Before using NGTO Builder 2, **make sure to back up your world data**. There have been cases where world data was damaged during debugging.<br>
The author is not responsible for any damage or loss caused by using this pack.

## ダウンロード / Download
- [ダウンロード / Download](https://drive.google.com/file/d/1GgzXnih1sC4GH5fL-E9cit6_kFX0aeWh/view?usp=sharing)
- [最新リリース / New Release](https://github.com/hi03s/NGTOBuilder2/releases)

## 使い方解説記事 / How to use

- 準備中

## 草木ブラシの外部プリセット

[外部プリセットの作成・導入方法](docs/plants-brush-presets.md)

## ツール内容 / Tools

ツール使用中に **TABを長押し**すると、11種類のツールを選ぶ円形メニューが開きます。
マウスまたは左右キーで選択し、TABを離すか左クリックで確定、Escで取り消します。
生成・Undo・要求の処理中は切り替えできません。

### ● 地面設置

線路/座標を指定して広い地面を生成します<br>
Generates a wide ground surface by specifying routes or coordinates.

約4m間隔の断面を結ぶ箱形状を作り、各XZ列の上端から共通の底面Yまで埋めます。
重なった部分は高い上端を採用します。プレビューはブロック枠ではなく簡易面表示です。
地面設置の生成上限は50万ブロックです。

全ツールの生成・Undo速度は1,000ブロック/tick（20TPS時に毎秒2万ブロック）です。

### ● ライン設置

線路/座標を指定してワールド上に手持ちのミニチュアブロックを生成します<br>
Generates the miniature block you are holding in the world by specifying routes or coordinates.

### ● 計測

距離を測定する便利ツールです<br>
Provides a convenient tool for measuring distances.

### ● プロップ設置

角度をつけてワールド上に手持ちのミニチュアブロックを生成します<br>
Generates the miniature block you are holding in the world with an angle applied.

### ● プロップ配列設置

インベントリ内にあるミニチュアブロックの配置通りにワールド上に生成します<br>
Generates miniature blocks in the world according to their arrangement in your inventory.

### ● ワイヤー設置

手持ちのワイヤーアイテムとスロットバーにある碍子からワイヤーを設置します<br>
Places wires using the wire item you are holding and the insulators in your hotbar.

### ● 山脈生成

指定した稜線と設定をもとに山脈地形を生成します<br>
Generates mountain terrain from selected ridgelines and settings.

### ● 草木ブラシ

プリセットから草木を読み込み、指定範囲に配置または削除します<br>
Loads vegetation from external presets and places or removes it within the selected brush range.

### ● 積雪ブラシ

範囲内に雪を積もらせたり、雪を溶かしたりします<br>
Accumulates or melts snow within the selected brush range.

### ● ビーム設置

手持ちのワイヤーアイテムとスロットバーにある碍子から架線ビームを設置します<br>
Places overhead wire beams using the wire item you are holding and the insulators in your hotbar.

### ● 架線設置

手持ちのワイヤーアイテムとスロットバーにある碍子から架線を設置します<br>
Places overhead wires using the wire item you are holding and the insulators in your hotbar.

## RTMバージョン / RTM Version

### MC1.7.10

- [RTM1.7.10.46～](https://www.curseforge.com/minecraft/mc-mods/realtrainmod/files/all?page=1&pageSize=20&version=1.7.10) ※1
- [KaizPatchX-1.10.4～](https://github.com/Kai-Z-JP/KaizPatchX)

### MC1.12

- [RTM2.4.24～](https://www.curseforge.com/minecraft/mc-mods/realtrainmod/files/all?page=1&pageSize=20&version=1.12.2) ※1
- [fixRTM-2.0.28～](https://img.shields.io/badge/fixRTM-2.0.28%EF%BD%9E-1082c3)
- [AppleExtended-2.5.3～](https://github.com/ringo-1234/AppleExtended)

### MC1.21.1

- [RTMUnofficial-1.0.15～](https://github.com/325-Sunnygo/RealTrainModUnofficial)  
  
※1:offsetが未実装のため、一部のブロックがプレビューどおりに設置されません。  
Due to the "offset" not being implemented, some blocks are not placed exactly as shown in the preview.

## 導入方法 / How to install

RealTrainModを導入した状態でmodsフォルダにパックを導入します。<br>
Install RealTrainMod first, then put this pack into your `mods` folder.<br>

## 開発 / Development

`rtmx.json`でKaizPatch、RTM 1.7.10、AppleExtended、RTM 1.12.2の4ターゲットを設定しています。
KaizPatchは自動分割APIを含むv1.10.4と`jp.kaiz`パッケージをスキャンします。
AppleExtendedはSRBXと同じv2.5.3をスキャンし、`applelib`の検出で専用ターゲットへ切り替えます。
共通の1.12.2互換APIは`mc1122`から継承します。

```sh
pnpm gen
pnpm build
node --test tests/*.test.cjs
pnpm zip
```

Java 8のNashornでもツール切り替えのGUIコールバックを検証できます（`pnpm build`後）。

```sh
node -e "require('fs').mkdirSync('artifacts/tool-wheel-tests',{recursive:true})"
javac -d artifacts/tool-wheel-tests tests/NGTOToolWheelScreenFixture.java
jjs -cp artifacts/tool-wheel-tests -scripting tests/tool_wheel_nashorn.js
```

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.

# Проверка оригинального ядра PoB 2
Проверено на PoB v0.25.0, commit `9a094f80853e72e5ca4a71530363dd5ea478dcb0`, без изменения его исходников и без копирования данных/изображений в проект. Основание теста: [TestOffence_spec.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.25.0/spec/System/TestOffence_spec.lua), запуск через [HeadlessWrapper](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.25.0/src/HeadlessWrapper.lua).
 
```sh
git clone --depth 1 --branch v0.25.0 https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git
npm run verify:pob -- ./PathOfBuilding-PoE2
```

Нужен LuaJIT с синтаксисом составного присваивания и модуль lua-utf8 0.1.6. Старый LuaJIT не понимает оператор `+=`, проверка на нём и не должна проходить. Для воспроизведения см. [Dockerfile оригинала](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.25.0/Dockerfile): LuaJIT commit `2460b3ff93a1c955de3d62cfc825de7d68dc272e`. Если двоичный файл не в PATH, укажите переменную `POE2_LUAJIT`; если модуль не находится, нужен корректный `LUA_CPATH`. Для обычного запуска интерфейса эти зависимости не нужны.

Дымовой тест передаёт PoB жезл, Fireball и мод конвертации. Проверенные выходы: PhysicalMinBase 2; ColdSummedMinBase 0.5; Hit DPS 125.725. Это проверка возможности повторного использования движка, не расчёт существующих билдов. Релиз PoB не содержит точного эффекта `ChargedSlashPlayer` в своих таблицах расчёта; текущие шесть игровых эталонов остаются в собственной регрессии. Следующий шаг: отдельный локальный адаптер импорта версий, явные ошибки для неизвестных навыков, сверка выхода со штатным PoB. В UI PoB ещё не подключён.

## Лицензия тестового фрагмента
Источник: [лицензия PoB](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.25.0/LICENSE.md). Лицензия кода не даёт разрешения на распространение оригинальных данных и изображений игры.

Copyright (c) 2016 David Gowor

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE

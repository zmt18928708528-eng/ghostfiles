/* Ghost Files · 演示案例：一个乱糟糟的期末项目文件夹（纯数据，浏览器中再转成 File） */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};

  function t(month, day, hour, minute) { return new Date(2024, month - 1, day, hour || 10, minute || 0).getTime(); }
  function lines(arr) { return arr.join('\n') + '\n'; }

  var thesisV1 = [
    '# 基于深度学习的校园流浪猫识别系统',
    '',
    '## 摘要',
    '本文提出一种识别校园流浪猫的方法。',
    '',
    '## 1 引言',
    '校园里有很多猫。',
    '我们想知道每只猫是谁。',
    '',
    '## 2 方法',
    '使用卷积神经网络。',
    '',
    '## 3 实验',
    'TODO'
  ];
  var thesisV2 = [
    '# 基于深度学习的校园流浪猫识别系统',
    '',
    '## 摘要',
    '本文提出一种基于 ResNet 的校园流浪猫个体识别方法。',
    '',
    '## 1 引言',
    '校园里生活着大量流浪猫，志愿者难以追踪每只猫的健康状况。',
    '我们想知道每只猫是谁。',
    '',
    '## 2 方法',
    '使用 ResNet-50 提取花纹特征。',
    '使用余弦相似度进行个体匹配。',
    '',
    '## 3 实验',
    '在 1,200 张照片上测试，准确率 81%。',
    'TODO：补充对比实验'
  ];
  var thesisFinal = thesisV2.slice();
  thesisFinal.splice(7, 1, '本文希望为每只猫建立“数字档案”。');
  thesisFinal.splice(14, 2, '在 3,400 张照片上测试，准确率 91.3%。', '对比 SIFT 特征，提升 17 个百分点。');
  thesisFinal.push('', '## 4 结论', '方法可行，已在两个校区试运行。');
  var thesisReallyFinal = thesisFinal.slice();
  thesisReallyFinal.splice(3, 1, '本文提出一种基于 ResNet 与注意力机制的校园流浪猫个体识别方法。');
  thesisReallyFinal.push('', '## 致谢', '感谢食堂阿姨提供猫粮赞助。');
  var thesisFix = thesisReallyFinal.slice();
  thesisFix.splice(thesisFix.length - 1, 1, '感谢导师的指导，感谢食堂阿姨提供猫粮赞助。');

  var budget1 = ['项目,金额,备注', '猫粮,300,', '相机,1200,借用', '打印,80,'];
  var budget2 = ['项目,金额,备注', '猫粮,450,增加两个投喂点', '相机,0,改为借用实验室', '打印,80,', '服务器,200,'];
  var budget3 = ['项目,金额,备注', '猫粮,450,增加两个投喂点', '相机,0,改为借用实验室', '打印,120,海报', '服务器,200,', '合计,770,'];

  function ghostSvg(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">\n' +
      '  <path d="M10 60 A50 50 0 0 1 110 60 L110 130 L95 115 L80 130 L60 115 L40 130 L25 115 L10 130 Z" fill="' + color + '"/>\n' +
      '  <circle cx="42" cy="60" r="9" fill="#1d1b2c"/>\n' +
      '  <circle cx="78" cy="60" r="9" fill="#1d1b2c"/>\n' +
      '</svg>\n';
  }
  function photoSvg(sky, ground, sun) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110" width="160" height="110">\n' +
      '  <rect width="160" height="110" fill="' + sky + '"/>\n' +
      '  <circle cx="' + sun + '" cy="30" r="14" fill="#ffd36b"/>\n' +
      '  <path d="M0 80 Q40 55 80 78 T160 70 V110 H0 Z" fill="' + ground + '"/>\n' +
      '</svg>\n';
  }

  var notes1 = lines(['周会 3/12', '- 确定选题：流浪猫识别', '- 小王负责拍照', '- 下周交开题报告']);
  var notes2 = lines(['周会 3/12', '- 确定选题：流浪猫识别', '- 小王负责拍照，小李负责标注', '- 下周五交开题报告', '- 申请实验室 GPU']);

  var outline1 = lines(['答辩大纲', '1. 背景：校园流浪猫', '2. 方法：ResNet', '3. 结果', '4. Q&A']);
  var outline2 = lines(['答辩大纲', '1. 背景：校园流浪猫（加一张猫图）', '2. 方法：ResNet + 注意力', '3. 结果：91.3%', '4. 展望', '5. Q&A']);

  var cfg1 = lines(['{', '  "model": "resnet50",', '  "lr": 0.001,', '  "epochs": 30', '}']);
  var cfg2 = lines(['{', '  "model": "resnet50",', '  "lr": 0.0003,', '  "epochs": 60,', '  "attention": true', '}']);

  GF.demo = {
    folder: '期末项目_乱糟糟',
    files: [
      { path: '论文/毕业论文_v1.md', mtime: t(3, 1, 23, 47), content: lines(thesisV1), type: 'text/markdown' },
      { path: '论文/毕业论文_v2.md', mtime: t(3, 9, 2, 13), content: lines(thesisV2), type: 'text/markdown' },
      { path: '论文/毕业论文_最终版.md', mtime: t(3, 20, 18, 30), content: lines(thesisFinal), type: 'text/markdown' },
      { path: '论文/毕业论文_最终版(1).md', mtime: t(3, 21, 9, 5), content: lines(thesisFinal), type: 'text/markdown' },
      { path: '下载/毕业论文_最终版.md', mtime: t(3, 22, 14, 0), content: lines(thesisFinal), type: 'text/markdown' },
      { path: '论文/毕业论文_真的最终版.md', mtime: t(4, 2, 1, 30), content: lines(thesisReallyFinal), type: 'text/markdown' },
      { path: '论文/毕业论文_真的最终版_改.md', mtime: t(4, 5, 22, 10), content: lines(thesisFix), type: 'text/markdown' },

      { path: '数据/预算_2024-03-01.csv', mtime: t(3, 1, 15), content: lines(budget1), type: 'text/csv' },
      { path: '数据/预算_2024-03-15.csv', mtime: t(3, 15, 16), content: lines(budget2), type: 'text/csv' },
      { path: '数据/预算_2024-04-01.csv', mtime: t(4, 1, 11), content: lines(budget3), type: 'text/csv' },
      { path: '数据/预算_2024-04-01 copy.csv', mtime: t(4, 1, 11, 20), content: lines(budget3), type: 'text/csv' },

      { path: '素材/幽灵吉祥物.svg', mtime: t(3, 3), content: ghostSvg('#e9e4ff'), type: 'image/svg+xml' },
      { path: '素材/幽灵吉祥物-new.svg', mtime: t(3, 18), content: ghostSvg('#bff3e1'), type: 'image/svg+xml' },
      { path: '素材/幽灵吉祥物 副本.svg', mtime: t(3, 4), content: ghostSvg('#e9e4ff'), type: 'image/svg+xml' },
      { path: '桌面/幽灵吉祥物.svg', mtime: t(3, 5), content: ghostSvg('#e9e4ff'), type: 'image/svg+xml' },

      { path: '会议/meeting-notes.txt', mtime: t(3, 12, 20), content: notes1, type: 'text/plain' },
      { path: '会议/meeting notes edited.txt', mtime: t(3, 13, 9), content: notes2, type: 'text/plain' },

      { path: '答辩/presentation_outline.txt', mtime: t(4, 10), content: outline1, type: 'text/plain' },
      { path: '答辩/presentaton_outline.txt', mtime: t(4, 12), content: outline2, type: 'text/plain' },

      { path: '代码/train_config.json', mtime: t(3, 10), content: cfg1, type: 'application/json' },
      { path: '备份/train_config.json', mtime: t(3, 25), content: cfg2, type: 'application/json' },

      { path: '照片/IMG_2041.svg', mtime: t(3, 6, 8), content: photoSvg('#9bd3ff', '#6bbf73', 40), type: 'image/svg+xml' },
      { path: '照片/IMG_2042.svg', mtime: t(3, 6, 8, 1), content: photoSvg('#ffb38a', '#8a6bbf', 120), type: 'image/svg+xml' },
      { path: '微信/IMG_2041.svg', mtime: t(3, 7, 12), content: photoSvg('#9bd3ff', '#6bbf73', 40), type: 'image/svg+xml' },

      { path: 'todo.md', mtime: t(4, 6), content: lines(['- [ ] 改格式', '- [x] 交初稿', '- [ ] 喂猫']), type: 'text/markdown' },
      { path: '数据/课程表.csv', mtime: t(2, 26), content: lines(['周一,机器学习', '周三,数据库', '周五,体育']), type: 'text/csv' },
      { path: '新建文本文档.txt', mtime: t(3, 2), content: '', type: 'text/plain' },
      { path: '.DS_Store', mtime: t(4, 1), content: 'Bud1', type: 'application/octet-stream' }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

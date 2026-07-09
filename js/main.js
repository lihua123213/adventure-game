window.addEventListener('load', () => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffdd57';
  ctx.font = '16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('加载中...', canvas.width / 2, canvas.height / 2 - 10);
  ctx.fillStyle = '#888';
  ctx.font = '11px monospace';
  ctx.fillText('如果长时间停留在此，请按 F12 查看控制台', canvas.width / 2, canvas.height / 2 + 14);
  ctx.textAlign = 'start';

  const game = new Game('gameCanvas');
  game.init().then(() => {
    console.log('Game initialized successfully');
  }).catch(err => {
    console.error('Game init error:', err);
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f44';
    ctx.font = '14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('加载出错: ' + err.message, canvas.width / 2, canvas.height / 2 - 10);
    ctx.fillText('请检查所有图片文件是否存在', canvas.width / 2, canvas.height / 2 + 10);
    ctx.textAlign = 'start';
  });
});

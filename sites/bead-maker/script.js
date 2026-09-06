const dropArea = document.getElementById('dropArea');
const fileInput = document.getElementById('fileInput');
const controlsSection = document.getElementById('controlsSection');
const previewSection = document.getElementById('previewSection');
const colorStatsSection = document.getElementById('colorStatsSection');
const beadStatsSection = document.getElementById('beadStatsSection');
const pixelWidthInput = document.getElementById('pixelWidth');
const pixelWidthSlider = document.getElementById('pixelWidthSlider');
const showGridCheckbox = document.getElementById('showGrid');
const startBtn = document.getElementById('startBtn');
const originalCanvas = document.getElementById('originalCanvas');
const pixelatedCanvas = document.getElementById('pixelatedCanvas');
const beadCanvas = document.getElementById('beadCanvas');
const beadViewCanvas = document.getElementById('beadViewCanvas');
const pixelGridCanvas = document.getElementById('pixelGridCanvas');
const beadGridCanvas = document.getElementById('beadGridCanvas');
const exportPixelBtn = document.getElementById('exportPixelBtn');
const exportBeadBtn = document.getElementById('exportBeadBtn');
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightboxImg');
const pixelSizeInfo = document.getElementById('pixelSizeInfo');
const beadSizeInfo = document.getElementById('beadSizeInfo');
const colorCount = document.getElementById('colorCount');
const colorPalette = document.getElementById('colorPalette');
const colorTableBody = document.getElementById('colorTableBody');
const beadColorCount = document.getElementById('beadColorCount');
const beadColorPalette = document.getElementById('beadColorPalette');
const beadColorTableBody = document.getElementById('beadColorTableBody');

const originalCtx = originalCanvas.getContext('2d');
const pixelatedCtx = pixelatedCanvas.getContext('2d');
const beadCtx = beadCanvas.getContext('2d');
const beadViewCtx = beadViewCanvas.getContext('2d');
const pixelGridCtx = pixelGridCanvas.getContext('2d');
const beadGridCtx = beadGridCanvas.getContext('2d');

let originalImage = null;
let currentPixelData = null;
let currentTargetWidth = 0;
let currentTargetHeight = 0;
let currentCellSize = 0; // 每个格子占用的整数像素数，保证完美像素对齐
let currentBeadViewCell = 0; // 圆角预览层每个豆子的像素数
let beadColors = [];

async function loadBeadColors() {
    try {
        const response = await fetch('bead_color.json');
        const data = await response.json();
        beadColors = Object.entries(data).map(([name, hex]) => {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);
            return { name, r, g, b, hex };
        });
        console.log(`已加载 ${beadColors.length} 种拼豆颜色`);
    } catch (error) {
        console.error('加载拼豆颜色失败:', error);
    }
}

loadBeadColors();

function findClosestBeadColor(r, g, b) {
    let closestColor = null;
    let minDistance = Infinity;

    for (const color of beadColors) {
        const distance = Math.sqrt(
            Math.pow(r - color.r, 2) +
            Math.pow(g - color.g, 2) +
            Math.pow(b - color.b, 2)
        );
        if (distance < minDistance) {
            minDistance = distance;
            closestColor = color;
        }
    }

    return closestColor;
}

pixelWidthSlider.addEventListener('input', (e) => {
    pixelWidthInput.value = e.target.value;
});

pixelWidthInput.addEventListener('input', (e) => {
    let value = parseInt(e.target.value);
    if (value < 8) value = 8;
    if (value > 200) value = 200;
    pixelWidthSlider.value = value;
    e.target.value = value;
});

dropArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropArea.classList.add('dragover');
});

dropArea.addEventListener('dragleave', () => {
    dropArea.classList.remove('dragover');
});

dropArea.addEventListener('drop', (e) => {
    e.preventDefault();
    dropArea.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFile(files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFile(e.target.files[0]);
    }
});

function handleFile(file) {
    if (!file.type.match('image/jpeg') && !file.type.match('image/png')) {
        alert('请上传JPG或PNG格式的图片');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            originalImage = img;
            controlsSection.style.display = 'flex';
            previewSection.style.display = 'block';
            
            const maxWidth = 400;
            const ratio = Math.min(maxWidth / img.width, 1);
            const displayWidth = Math.max(1, Math.round(img.width * ratio));
            const displayHeight = Math.max(1, Math.round(img.height * ratio));

            originalCanvas.width = displayWidth;
            originalCanvas.height = displayHeight;

            originalCtx.drawImage(img, 0, 0, displayWidth, displayHeight);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

showGridCheckbox.addEventListener('change', () => {
    if (currentPixelData) {
        redrawGridOverlays();
    }
});

startBtn.addEventListener('click', () => {
    if (!originalImage) return;
    
    const pixelWidth = parseInt(pixelWidthInput.value);
    if (pixelWidth < 8 || pixelWidth > 200) {
        alert('宽度请在8-200之间');
        return;
    }
    
    pixelateImage(pixelWidth);
});

function pixelateImage(targetWidth) {
    const ratio = originalImage.height / originalImage.width;
    const targetHeight = Math.round(targetWidth * ratio);

    currentTargetWidth = targetWidth;
    currentTargetHeight = targetHeight;

    // 图像画布底层 = 每颗豆子 1 个像素，物理上保证每个格子只有一种颜色；
    // 网格画在独立叠加层上，分辨率 = 整数格宽 × 格数
    currentCellSize = Math.max(1, Math.floor(originalCanvas.width / targetWidth));

    pixelatedCanvas.width = targetWidth;
    pixelatedCanvas.height = targetHeight;
    beadCanvas.width = targetWidth;
    beadCanvas.height = targetHeight;

    pixelGridCanvas.width = currentCellSize * targetWidth;
    pixelGridCanvas.height = currentCellSize * targetHeight;
    beadGridCanvas.width = currentCellSize * targetWidth;
    beadGridCanvas.height = currentCellSize * targetHeight;

    // 拼豆圆角预览层的每豆像素数（长边约 960px，保证圆角平滑）
    currentBeadViewCell = Math.max(6, Math.floor(960 / targetWidth));
    beadViewCanvas.width = currentBeadViewCell * targetWidth;
    beadViewCanvas.height = currentBeadViewCell * targetHeight;

    pixelSizeInfo.textContent = `${targetWidth} × ${targetHeight}`;
    beadSizeInfo.textContent = `${targetWidth} × ${targetHeight}`;
    
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    
    tempCanvas.width = targetWidth;
    tempCanvas.height = targetHeight;
    
    tempCtx.drawImage(originalImage, 0, 0, targetWidth, targetHeight);
    
    const pixelatedData = tempCtx.getImageData(0, 0, targetWidth, targetHeight);
    currentPixelData = pixelatedData;
    
    calculateColorStats(pixelatedData, targetWidth, targetHeight);
    generateBeadImage(pixelatedData, targetWidth, targetHeight);
    
    colorStatsSection.style.display = 'block';
    beadStatsSection.style.display = 'block';
    
    redrawPixelatedImage();
    redrawBeadImage();
}

function redrawPixelatedImage() {
    // 底层每颗豆子 1 像素，直接整块写入，颜色天然纯净
    pixelatedCtx.putImageData(currentPixelData, 0, 0);
    redrawGridOverlays();
}

function redrawBeadImage() {
    const imgData = beadCtx.createImageData(currentTargetWidth, currentTargetHeight);
    const data = imgData.data;

    for (let i = 0; i < currentPixelData.data.length; i += 4) {
        const r = currentPixelData.data[i];
        const g = currentPixelData.data[i + 1];
        const b = currentPixelData.data[i + 2];

        const closestColor = findClosestBeadColor(r, g, b);

        data[i] = closestColor.r;
        data[i + 1] = closestColor.g;
        data[i + 2] = closestColor.b;
        data[i + 3] = 255;
    }

    // 导出源：1px/豆 完美像素画布（隐藏）
    beadCtx.putImageData(imgData, 0, 0);
    // 显示层：圆角豆子预览
    redrawBeadView(imgData);
    redrawGridOverlays();
}

function redrawBeadView(imgData) {
    const cell = currentBeadViewCell;
    const ctx = beadViewCtx;
    const inset = Math.max(1, Math.round(cell * 0.08));
    const beadSize = cell - inset * 2;
    const radius = beadSize * 0.35;

    ctx.clearRect(0, 0, beadViewCanvas.width, beadViewCanvas.height);

    for (let y = 0; y < currentTargetHeight; y++) {
        for (let x = 0; x < currentTargetWidth; x++) {
            const i = (y * currentTargetWidth + x) * 4;
            const r = imgData.data[i];
            const g = imgData.data[i + 1];
            const b = imgData.data[i + 2];

            ctx.fillStyle = `rgb(${r},${g},${b})`;
            drawRoundedRect(
                ctx,
                x * cell + inset,
                y * cell + inset,
                beadSize,
                beadSize,
                radius
            );
            ctx.fill();
        }
    }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, r);
    } else {
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
}

function redrawGridOverlays() {
    if (showGridCheckbox.checked) {
        // drawGrid 不自行清屏（导出时要在已有图像上叠加），这里先清叠加层
        pixelGridCtx.clearRect(0, 0, pixelGridCanvas.width, pixelGridCanvas.height);
        beadGridCtx.clearRect(0, 0, beadGridCanvas.width, beadGridCanvas.height);
        drawGrid(pixelGridCtx, currentCellSize, 'pixel', true);
        drawGrid(beadGridCtx, currentCellSize, 'bead', true);
        pixelGridCanvas.style.display = 'block';
        beadGridCanvas.style.display = 'block';
    } else {
        pixelGridCanvas.style.display = 'none';
        beadGridCanvas.style.display = 'none';
    }
}

function generateBeadImage(pixelatedData, targetWidth, targetHeight) {
    const colorMap = new Map();
    const totalPixels = targetWidth * targetHeight;

    for (let i = 0; i < pixelatedData.data.length; i += 4) {
        const r = pixelatedData.data[i];
        const g = pixelatedData.data[i + 1];
        const b = pixelatedData.data[i + 2];

        const closestColor = findClosestBeadColor(r, g, b);
        const colorKey = closestColor.name;

        if (colorMap.has(colorKey)) {
            colorMap.set(colorKey, colorMap.get(colorKey) + 1);
        } else {
            colorMap.set(colorKey, 1);
        }
    }

    const colorArray = Array.from(colorMap.entries()).map(([name, count]) => {
        const color = beadColors.find(c => c.name === name);
        return {
            name: color.name,
            r: color.r,
            g: color.g,
            b: color.b,
            hex: color.hex,
            count,
            percentage: (count / totalPixels * 100).toFixed(2)
        };
    });

    colorArray.sort((a, b) => b.count - a.count);

    displayBeadColorPalette(colorArray);
    displayBeadColorTable(colorArray);
}

function drawGrid(ctx, cellSize, mode, withLabels) {
    const boldStep = 5; // 每 5 格一条粗线
    const isBead = mode === 'bead';
    const canvasWidth = ctx.canvas.width;
    const canvasHeight = ctx.canvas.height;

    // 注意：这里不清屏，网格直接叠加在已有内容上（叠加层的清屏在 redrawGridOverlays 里做）
    ctx.font = '10px Arial';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let x = 0; x <= currentTargetWidth; x++) {
        const bold = x % boldStep === 0;
        if (!isBead && !bold) continue; // 像素图只画每 5 格的线
        ctx.strokeStyle = bold ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = bold ? 2 : 1;
        const posX = Math.round(x * cellSize) + 0.5;
        ctx.beginPath();
        ctx.moveTo(posX, 0);
        ctx.lineTo(posX, canvasHeight);
        ctx.stroke();

        if (withLabels && x < currentTargetWidth && x % boldStep === 0) {
            ctx.fillText(x.toString(), posX + (boldStep * cellSize) / 2, 8);
        }
    }

    ctx.textAlign = 'left';
    for (let y = 0; y <= currentTargetHeight; y++) {
        const bold = y % boldStep === 0;
        if (!isBead && !bold) continue;
        ctx.strokeStyle = bold ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = bold ? 2 : 1;
        const posY = Math.round(y * cellSize) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, posY);
        ctx.lineTo(canvasWidth, posY);
        ctx.stroke();

        if (withLabels && y < currentTargetHeight && y % boldStep === 0) {
            ctx.fillText(y.toString(), 2, posY + (boldStep * cellSize) / 2);
        }
    }
}

function exportCanvasImage(canvas, baseName, mode, gridCellSize) {
    if (!currentPixelData) return;

    // 整数倍最近邻放大导出，保证导出图同样是完美像素
    const scale = Math.max(1, Math.floor(1000 / canvas.width));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = canvas.width * scale;
    outCanvas.height = canvas.height * scale;

    const outCtx = outCanvas.getContext('2d');
    outCtx.imageSmoothingEnabled = false;
    outCtx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);

    // 按页面「显示网格」勾选状态决定导出图是否带网格（导出图不带数字标号）
    if (showGridCheckbox.checked) {
        drawGrid(outCtx, gridCellSize || scale, mode, false);
    }

    const link = document.createElement('a');
    link.href = outCanvas.toDataURL('image/png');
    link.download = `${baseName}_${canvas.width}x${canvas.height}.png`;
    link.click();
}

exportPixelBtn.addEventListener('click', () => exportCanvasImage(pixelatedCanvas, 'pixelated', 'pixel'));
// 拼豆图导出圆角豆子渲染层（和预览一致），网格按每豆实际像素数绘制
exportBeadBtn.addEventListener('click', () => exportCanvasImage(beadViewCanvas, 'bead', 'bead', currentBeadViewCell));

// 点击像素图 / 拼豆预览图放大查看，点击暗处或按 Esc 关闭
function openLightbox(canvas) {
    if (!currentPixelData) return;
    lightboxImg.src = canvas.toDataURL('image/png');
    // 像素图放大保持锐利方块，圆角豆图用平滑缩放
    lightboxImg.style.imageRendering = canvas === pixelatedCanvas ? 'pixelated' : 'auto';
    lightbox.style.display = 'flex';
}

pixelatedCanvas.addEventListener('click', () => openLightbox(pixelatedCanvas));
beadViewCanvas.addEventListener('click', () => openLightbox(beadViewCanvas));
lightbox.addEventListener('click', () => {
    lightbox.style.display = 'none';
    lightboxImg.src = '';
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightbox.style.display === 'flex') {
        lightbox.style.display = 'none';
        lightboxImg.src = '';
    }
});

function calculateColorStats(pixelData, width, height) {
    const colorMap = new Map();
    const totalPixels = width * height;
    
    for (let i = 0; i < pixelData.data.length; i += 4) {
        const r = pixelData.data[i];
        const g = pixelData.data[i + 1];
        const b = pixelData.data[i + 2];
        const colorKey = `${r},${g},${b}`;
        
        if (colorMap.has(colorKey)) {
            colorMap.set(colorKey, colorMap.get(colorKey) + 1);
        } else {
            colorMap.set(colorKey, 1);
        }
    }
    
    const colorArray = Array.from(colorMap.entries()).map(([key, count]) => {
        const [r, g, b] = key.split(',').map(Number);
        return { r, g, b, count, percentage: (count / totalPixels * 100).toFixed(2) };
    });
    
    colorArray.sort((a, b) => b.count - a.count);
    
    colorCount.textContent = colorArray.length;
    
    displayColorPalette(colorArray);
    displayColorTable(colorArray);
}

function displayColorPalette(colors) {
    colorPalette.innerHTML = '';
    
    colors.forEach(color => {
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.backgroundColor = `rgb(${color.r},${color.g},${color.b})`;
        swatch.title = `RGB(${color.r}, ${color.g}, ${color.b}) - ${color.count} pixels (${color.percentage}%)`;
        colorPalette.appendChild(swatch);
    });
}

function displayColorTable(colors) {
    colorTableBody.innerHTML = '';
    
    colors.forEach(color => {
        const row = document.createElement('tr');
        
        const colorCell = document.createElement('td');
        colorCell.className = 'color-cell';
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.backgroundColor = `rgb(${color.r},${color.g},${color.b})`;
        colorCell.appendChild(swatch);
        
        const rgbCell = document.createElement('td');
        rgbCell.textContent = `${color.r}, ${color.g}, ${color.b}`;
        
        const countCell = document.createElement('td');
        countCell.textContent = color.count;
        
        const percentCell = document.createElement('td');
        percentCell.textContent = `${color.percentage}%`;
        
        row.appendChild(colorCell);
        row.appendChild(rgbCell);
        row.appendChild(countCell);
        row.appendChild(percentCell);
        
        colorTableBody.appendChild(row);
    });
}

function displayBeadColorPalette(colors) {
    beadColorPalette.innerHTML = '';
    
    colors.forEach(color => {
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.backgroundColor = color.hex;
        swatch.title = `${color.name} - RGB(${color.r}, ${color.g}, ${color.b}) - ${color.count} pixels (${color.percentage}%)`;
        beadColorPalette.appendChild(swatch);
    });

    beadColorCount.textContent = colors.length;
}

function displayBeadColorTable(colors) {
    beadColorTableBody.innerHTML = '';
    
    colors.forEach(color => {
        const row = document.createElement('tr');
        
        const colorCell = document.createElement('td');
        colorCell.className = 'color-cell';
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.backgroundColor = color.hex;
        colorCell.appendChild(swatch);
        
        const nameCell = document.createElement('td');
        nameCell.textContent = color.name;
        
        const rgbCell = document.createElement('td');
        rgbCell.textContent = `${color.r}, ${color.g}, ${color.b}`;
        
        const countCell = document.createElement('td');
        countCell.textContent = color.count;
        
        const percentCell = document.createElement('td');
        percentCell.textContent = `${color.percentage}%`;
        
        row.appendChild(colorCell);
        row.appendChild(nameCell);
        row.appendChild(rgbCell);
        row.appendChild(countCell);
        row.appendChild(percentCell);
        
        beadColorTableBody.appendChild(row);
    });
}
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PDFDocument } from 'pdf-lib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 递归获取文件夹中所有PDF文件
 */
function getPdfFilesRecursive(folderPath) {
    let pdfFiles = [];

    function scanDirectory(dirPath) {
        const items = fs.readdirSync(dirPath);

        for (const item of items) {
            const fullPath = path.join(dirPath, item);
            const stat = fs.statSync(fullPath);

            if (stat.isDirectory()) {
                // 递归扫描子目录
                scanDirectory(fullPath);
            } else if (stat.isFile()) {
                const ext = path.extname(item).toLowerCase();
                if (ext === '.pdf') {
                    pdfFiles.push(fullPath);
                }
            }
        }
    }

    scanDirectory(folderPath);

    // 按完整路径排序
    pdfFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    return pdfFiles;
}

/**
 * 显示进度条
 */
function showProgress(current, total, fileName) {
    const percentage = Math.floor((current / total) * 100);
    const barLength = 40;
    const filledLength = Math.floor((barLength * current) / total);
    const bar = '█'.repeat(filledLength) + '░'.repeat(barLength - filledLength);

    process.stdout.clearLine(0);
    process.stdout.cursorTo(0);
    process.stdout.write(
        `进度: [${bar}] ${percentage}% (${current}/${total}) - ${fileName}`
    );
}

/**
 * 合并PDF文件
 */
async function mergePdfFiles(inputFolder, outputFile) {
    try {
        console.log('开始递归扫描文件夹（包含所有子目录）...');
        const pdfFiles = getPdfFilesRecursive(inputFolder);

        if (pdfFiles.length === 0) {
            console.log('未找到.pdf文件！');
            return;
        }

        console.log(`找到 ${pdfFiles.length} 个PDF文件\n`);
        console.log('文件列表:');
        pdfFiles.forEach((file, index) => {
            console.log(`  ${index + 1}. ${path.relative(inputFolder, file)}`);
        });
        console.log('');

        // 创建新的PDF文档
        const mergedPdf = await PDFDocument.create();

        // 逐个读取并合并PDF
        for (let i = 0; i < pdfFiles.length; i++) {
            const file = pdfFiles[i];
            const fileName = path.basename(file);

            showProgress(i + 1, pdfFiles.length, fileName);

            try {
                // 读取PDF文件
                const pdfBytes = fs.readFileSync(file);
                const pdf = await PDFDocument.load(pdfBytes);

                // 复制所有页面
                const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
                copiedPages.forEach((page) => {
                    mergedPdf.addPage(page);
                });

            } catch (error) {
                console.error(`\n读取文件失败: ${fileName}`, error.message);
            }
        }

        console.log('\n\n正在保存合并后的文件...');

        // 保存合并后的PDF
        const mergedPdfBytes = await mergedPdf.save();
        fs.writeFileSync(outputFile, mergedPdfBytes);

        console.log(`\n✓ 合并完成！文件已保存至: ${outputFile}`);
        console.log(`共合并 ${pdfFiles.length} 个文件`);
        console.log(`总页数: ${mergedPdf.getPageCount()} 页`);

    } catch (error) {
        console.error('合并失败:', error);
        console.error(error.stack);
    }
}

// 主程序
const inputFolder = process.argv[2] || './pdf_files';
const outputFile = process.argv[3] || './merged_output.pdf';

console.log('='.repeat(60));
console.log('PDF文件合并工具');
console.log('='.repeat(60));
console.log(`输入文件夹: ${inputFolder}`);
console.log(`输出文件: ${outputFile}`);
console.log('='.repeat(60) + '\n');

mergePdfFiles(inputFolder, outputFile);
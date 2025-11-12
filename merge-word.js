import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 递归获取文件夹中所有Word文件
 */
function getWordFilesRecursive(folderPath) {
    let wordFiles = [];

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
                if (ext === '.docx') {
                    wordFiles.push(fullPath);
                }
            }
        }
    }

    scanDirectory(folderPath);

    // 按完整路径排序
    wordFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    return wordFiles;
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
 * 读取Word文档的XML内容
 */
function readWordXML(filePath) {
    const content = fs.readFileSync(filePath, 'binary');
    const zip = new PizZip(content);
    const documentXml = zip.file('word/document.xml').asText();
    return documentXml;
}

/**
 * 从XML中提取body内容
 */
function extractBodyContent(xml) {
    const bodyMatch = xml.match(/<w:body>([\s\S]*)<\/w:body>/);
    if (bodyMatch && bodyMatch[1]) {
        // 移除最后的sectPr（分节符），避免每个文档都创建新节
        let content = bodyMatch[1];
        content = content.replace(/<w:sectPr[\s\S]*?<\/w:sectPr>/g, '');
        return content;
    }
    return '';
}

/**
 * 合并Word文件
 */
async function mergeWordFiles(inputFolder, outputFile) {
    try {
        console.log('开始递归扫描文件夹（包含所有子目录）...');
        const wordFiles = getWordFilesRecursive(inputFolder);

        if (wordFiles.length === 0) {
            console.log('未找到.docx文件！');
            return;
        }

        console.log(`找到 ${wordFiles.length} 个Word文件\n`);
        console.log('文件列表:');
        wordFiles.forEach((file, index) => {
            console.log(`  ${index + 1}. ${path.relative(inputFolder, file)}`);
        });
        console.log('');

        // 读取第一个文件作为基础
        const firstFile = wordFiles[0];
        showProgress(1, wordFiles.length, path.basename(firstFile));

        const baseContent = fs.readFileSync(firstFile, 'binary');
        const zip = new PizZip(baseContent);

        // 获取基础文档的XML
        let documentXml = zip.file('word/document.xml').asText();
        let mergedBodyContent = extractBodyContent(documentXml);

        // 添加分页符和后续文件内容
        for (let i = 1; i < wordFiles.length; i++) {
            const file = wordFiles[i];
            const fileName = path.basename(file);

            showProgress(i + 1, wordFiles.length, fileName);

            try {
                const xml = readWordXML(file);
                const bodyContent = extractBodyContent(xml);

                // 添加分页符
                const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
                mergedBodyContent += pageBreak + bodyContent;

            } catch (error) {
                console.error(`\n读取文件失败: ${fileName}`, error.message);
            }
        }

        // 重新组装document.xml，保留最后一个sectPr
        const sectPrMatch = documentXml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/);
        const sectPr = sectPrMatch ? sectPrMatch[0] : '';

        const newDocumentXml = documentXml.replace(
            /<w:body>[\s\S]*<\/w:body>/,
            `<w:body>${mergedBodyContent}${sectPr}</w:body>`
        );

        // 更新ZIP中的document.xml
        zip.file('word/document.xml', newDocumentXml);

        console.log('\n\n正在保存合并后的文件...');

        // 生成新的Word文档
        const buffer = zip.generate({
            type: 'nodebuffer',
            compression: 'DEFLATE',
        });

        fs.writeFileSync(outputFile, buffer);

        console.log(`\n✓ 合并完成！文件已保存至: ${outputFile}`);
        console.log(`共合并 ${wordFiles.length} 个文件`);

    } catch (error) {
        console.error('合并失败:', error);
        console.error(error.stack);
    }
}

// 主程序
const inputFolder = process.argv[2] || './word_files';
const outputFile = process.argv[3] || './merged_output.docx';

console.log('='.repeat(60));
console.log('Word文件合并工具');
console.log('='.repeat(60));
console.log(`输入文件夹: ${inputFolder}`);
console.log(`输出文件: ${outputFile}`);
console.log('='.repeat(60) + '\n');

mergeWordFiles(inputFolder, outputFile);
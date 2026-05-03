import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const inputFile: string = path.resolve('assets/cropped_icon.jpg');
const outputDir: string = path.resolve('public');
const sizes: number[] = [16, 32, 48, 128];

// Create output directory if it doesn't exist
if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

const generateIcons = async () => {
    try {
        const promises = sizes.map(async (size: number) => {
            const outputFile = path.join(outputDir, `icon-${size}.png`);
            await sharp(inputFile)
                .resize(size, size)
                .toFormat('png')
                .toFile(outputFile);
            console.log(`Generated: icon-${size}.png`);
        });

        await Promise.all(promises);
        console.log('Successfully generated all icons!');
    } catch (err) {
        console.error('Error generating icons:', err);
        process.exit(1);
    }
};

generateIcons();

function getMimeType(filePath = "") {
  const lower = String(filePath).toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function fileToDataUrl(filePath) {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success(res) {
        resolve(`data:${getMimeType(filePath)};base64,${res.data}`);
      },
      fail() {
        reject(new Error('图片读取失败'));
      }
    });
  });
}

function chooseImages(count = 3) {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: async (res) => {
        try {
          const files = res.tempFiles || [];
          const images = [];
          for (const file of files) {
            images.push(await fileToDataUrl(file.tempFilePath));
          }
          resolve(images);
        } catch (error) {
          reject(error);
        }
      },
      fail() {
        reject(new Error('图片选择已取消'));
      }
    });
  });
}

module.exports = {
  chooseImages
};

import path from 'path';
import { fileURLToPath } from 'url';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import webpack from 'webpack';
import { BundleAnalyzerPlugin } from 'webpack-bundle-analyzer';
import mbtileMiddleware from './tile-server-middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isAnalyze = typeof globalThis.process !== 'undefined' && globalThis.process.env && globalThis.process.env.ANALYZE === 'true';
const isOfflineMapsEnabled = typeof globalThis.process !== 'undefined' && 
                              globalThis.process.env && 
                              globalThis.process.env.USE_OFFLINE_MAP && 
                              globalThis.process.env.USE_OFFLINE_MAP.trim() !== '';

export default {
  entry: './src/index.tsx',
  output: {
    path: path.resolve('dist'),
    filename: '[name].[contenthash].js',
    chunkFilename: '[name].[contenthash].chunk.js',
    clean: true,
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
  },
  optimization: {
    runtimeChunk: 'single',
    splitChunks: {
      chunks: 'all',
      maxInitialRequests: Infinity,
      minSize: 0,
      cacheGroups: {
        vendor: {
          test: /[\\/]node_modules[\\/]/,
          name(module) {

            const packageName = module.context.match(/[\\/]node_modules[\\/](.*?)([\\/]|$)/)[1];
            
            if (packageName.includes('maplibre-gl')) {
              return `vendor.maplibre`;
            }
            if (packageName.includes('turf')) {
              return `vendor.turf`;
            }
            if (packageName.includes('react') || packageName.includes('redux')) {
              return `vendor.react-redux`;
            }
            
            return `vendor.other`;
          },
        },
      },
    },
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
      {
        test: /\.(png|svg|jpg|jpeg|gif)$/i,
        type: 'asset/resource',
      },
    ],
  },
  plugins: [
    new webpack.DefinePlugin({
      'process.env': JSON.stringify(typeof globalThis.process !== 'undefined' ? {
        ...globalThis.process.env,
        USE_OFFLINE_MAP: globalThis.process.env.USE_OFFLINE_MAP || null,
        REACT_APP_USE_OFFLINE_MAP: globalThis.process.env.REACT_APP_USE_OFFLINE_MAP || globalThis.process.env.USE_OFFLINE_MAP || null,
      } : {
        USE_OFFLINE_MAP: null,
        REACT_APP_USE_OFFLINE_MAP: null
      })
    }),
    new HtmlWebpackPlugin({
      template: './public/index.html',
    }),
    ...(isAnalyze ? [
      new BundleAnalyzerPlugin({
        analyzerMode: 'static',
        openAnalyzer: false,
        generateStatsFile: true,
      })
    ] : []),
  ],
  devServer: {
    static: {
      directory: path.join(__dirname, 'public'),
    },
    compress: true,
    port: process.env.PORT || 3001,
    host: '0.0.0.0',
    allowedHosts: 'all',
    historyApiFallback: true,
    hot: true,
    watchFiles: ['src/**/*'],
    proxy: [
      {
        context: ['/video'],
        target: 'http://localhost:8082',
        pathRewrite: { '^/video': '' },
        changeOrigin: true,
        secure: false,
        logLevel: 'debug'
      }
    ],
    setupMiddlewares: (middlewares, devServer) => {
      if (!devServer) {
        throw new Error('webpack-dev-server is not defined');
      }
      
      if (isOfflineMapsEnabled) {
        mbtileMiddleware(devServer.app);
      } else {
        console.log('Offline maps are not enabled. Using MapTiler instead.');
      }
      
      return middlewares;
    },
  },
};

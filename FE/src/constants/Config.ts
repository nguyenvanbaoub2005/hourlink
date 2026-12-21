import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PRIVATE_IPV4_RE =
	/^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;

function resolveDevApiUrl(): string {
	const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
	// Trên Web dev chạy ngay trên máy dev (localhost / 127.0.0.1), ưu tiên gọi thẳng localhost:8085
	// để không bị tường lửa Windows (Wi-Fi Public) hoặc IP LAN cũ trong FE/.env chặn request.
	if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
		const host = window.location.hostname;
		const isLocalhost = host === 'localhost' || host === '127.0.0.1';
		const isRemoteHttps = Boolean(envUrl && envUrl.startsWith('https://'));
		if (isLocalhost && !isRemoteHttps) {
			return `http://${host}:8085/api`;
		}
		if (envUrl) {
			return envUrl;
		}
		return `http://${host}:8085/api`;
	}
	if (envUrl) {
		return envUrl;
	}
	// Trên Expo Go (LAN mode), tự nhận IPv4 nội bộ của máy chạy Metro để tránh lỗi khi DHCP đổi IP
	const hostUri =
		Constants.expoConfig?.hostUri ||
		(Constants as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
			.manifest2?.extra?.expoGo?.debuggerHost;
	if (hostUri) {
		const host = hostUri.split(':')[0];
		if (PRIVATE_IPV4_RE.test(host)) {
			return `http://${host}:8085/api`;
		}
	}
	return 'http://192.168.1.5:8085/api';
}

const ENV = {
	dev: {
		API_URL: resolveDevApiUrl(),
	},
	prod: {
		API_URL: process.env.EXPO_PUBLIC_API_URL || 'https://api.hourlink.vn/api',
	},
};

const getEnvVars = () => {
	if (__DEV__) return ENV.dev;
	return ENV.prod;
};

/**
 * Cấu hình Firebase — dùng cho chat realtime (chức năng 9.10).
 *
 * Lấy các giá trị này ở Firebase Console → Project settings → Your apps → Web app.
 * Đây là khoá công khai phía client, KHÔNG phải bí mật: quyền truy cập được
 * kiểm soát bằng Firestore Security Rules (xem BE/docs/FIREBASE_SETUP.md).
 *
 * Để trống nếu chưa tạo Firebase project — chat vẫn chạy qua REST, chỉ mất realtime.
 */
export const FIREBASE_CONFIG = {
	apiKey: 'AIzaSyDCHYS04eJWY9VZYyHhQ7LWnBlSpq7CbXA',
	authDomain: 'hourlink-41890.firebaseapp.com',
	projectId: 'hourlink-41890',
	storageBucket: 'hourlink-41890.firebasestorage.app',
	messagingSenderId: '596217560258',
	appId: '1:596217560258:web:8dd15b6e672742024f8f5b',
	measurementId: 'G-HL7CZ7L5J1',
};

/** Firebase đã được điền cấu hình hay chưa */
export const IS_FIREBASE_CONFIGURED = Boolean(
	FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId,
);

export default getEnvVars();

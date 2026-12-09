import axios from "axios";

const axiosInstance = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
    timeout: 10000,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json"
    }
});

// REQUEST INTERCEPTOR
axiosInstance.interceptors.request.use(
    (config) => {
        if (config.data instanceof FormData && config.headers) {
            delete config.headers["Content-Type"];
        }

        console.log(
            "API Request:",
            config.method?.toUpperCase() || "GET",
            config.url
        );

        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// RESPONSE INTERCEPTOR
axiosInstance.interceptors.response.use(
    (response) => {
        console.log("API Response:", response.status);
        return response;
    },
    (error) => {
        if (error.response) {
            console.error(
                "Server Error:",
                error.response.data
            );
        } else if (error.request) {
            console.error("Backend is not responding");
        } else {
            console.error("Request Error:", error.message);
        }

        return Promise.reject(error);
    }
);

export default axiosInstance;
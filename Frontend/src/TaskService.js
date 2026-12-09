import axiosInstance from "./api/axiosInstance";

export const getTasks = async () => {
    const response = await axiosInstance.get("/api/tasks");
    return response.data?.tasks ?? response.data;
};

export const getTaskById = async (id) => {
    const response = await axiosInstance.get(`/api/tasks/${id}`);
    return response.data;
};

export const createTask = async (taskData) => {
    const response = await axiosInstance.post("/api/tasks", taskData);
    return response.data;
};

export const updateTask = async (id, taskData) => {
    const response = await axiosInstance.put(`/api/tasks/${id}`, taskData);
    return response.data;
};

export const deleteTask = async (id) => {
    const response = await axiosInstance.delete(`/api/tasks/${id}`);
    return response.data;
};
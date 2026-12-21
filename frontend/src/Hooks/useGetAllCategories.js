import { useQuery } from "@tanstack/react-query";
import CategoriesService from "../services/Categories.service";

export const useGetAllCategories = () => {
  return useQuery({
    queryKey: ["getAllCat"],
    queryFn: async () => {
      const response = await CategoriesService.getAllCategories();
      return response.data;
    }, 
  });
};






// export const useGetProfile = (id) => {
//   return useQuery({
//     queryKey: ["useGetProfile"],
//     queryFn: async () => {
//       const response = await testServices.getProfile(id);
//       return response.data;
//     },
//   });
// };

import React, { useContext, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ChevronRightIcon, MagnifyingGlassIcon, FunnelIcon } from '@heroicons/react/24/solid';
import { CatContext } from '../../../Context/CatId/CatContext';
import { useParams } from 'react-router-dom';
import { SortContext } from '../../../Context/Sort/SortContext';

const FilterComponent = () => {
    const { dispatch:dispatch1 } = useContext(CatContext);
    const {dispatch:dispatch2} = useContext(SortContext);
  const {id} = useParams()
  const [isOpen, setIsOpen] = useState(false);

  // React Hook Form-ni sozlash
  const { register, handleSubmit } = useForm({
    defaultValues: {
      teacherName: '',
      searchText: '',
      sortByDate: false
    }
  });

  // Tugma bosilganda ishlaydigan funksiya
  const onSubmit = (data) => {
    let payVal;
    if(data.teacherName && data.searchText) {
      payVal = id +`&teacher=${data.teacherName}&search=${data.searchText}` 
    } else if (data.teacherName) {
       payVal = id+ `&teacher=${data.teacherName}`
    } else if (data.searchText) {
       payVal = id+ `&search=${data.searchText}`
    } else {
      payVal = id
    }
    dispatch1({
      type:"setValue",
      payload:payVal
    })

   dispatch2({
      type:"setValue",
      payload:data.sortByDate
    })
    console.log("Filtrlash ma'lumotlari:", data);
  };

  return (
    <div className="w-full bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800">
      <div className="app-shell px-4 sm:px-6 lg:px-8">

        {/* HEADER */}
        <div className="flex items-center justify-end h-12">
          <button
            onClick={() => setIsOpen(prev => !prev)}
            className="group flex items-center gap-1 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors duration-200"
          >
            <span className="text-xs font-semibold">Filtr</span>
            <ChevronRightIcon className={`w-4 h-4 transform transition-transform duration-300 ${isOpen ? 'rotate-90' : ''}`} />
          </button>
        </div>

        {/* BODY (Form) */}
        <div className={`overflow-hidden m-auto transition-all duration-500 ease-in-out ${isOpen ? 'max-h-150 opacity-100' : 'max-h-0 opacity-0'}`}>
          <form 
            onSubmit={handleSubmit(onSubmit)} 
            className="pt-6 pb-8 border-t border-gray-100 dark:border-gray-900 p-2"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6  items-end">


              {/* GENERAL SEARCH */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 ">
                  Mavzu
                </label>
                <div className="relative">
                  <input
                    {...register('searchText')}
                    type="text"
                    placeholder="Kalit so'zlar..."
                    className="w-full px-3 py-2.5 pl-9 text-sm bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-blue-500/40 transition-all"
                  />
                  <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                </div>
              </div>

              {/* CHECKBOX & SUBMIT BUTTON */}
              <div className="flex justify-between flex-col md:flex-row items-center w-full gap-4">
                <div className="flex items-center flex-1">
                  <label className="relative flex items-center gap-3 cursor-pointer group">
                    <input
                      {...register('sortByDate')}
                      type="checkbox"
                      className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 dark:bg-gray-900 dark:border-gray-700"
                    />
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Yangi videolar
                    </span>
                  </label>
                </div>
            

                <button
                  type="submit"
                  className="w-full md:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded shadow-lg shadow-blue-500/20 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <FunnelIcon className="w-4 h-4" />
                  QIDIRISH
                </button>
          
              </div>

            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default FilterComponent;




export const ThemeReducer = (state,action)=>{
    switch(action.type){
        case "setValue":
            return action.payload
        case "clear":
            return undefined // {...state,text:""}
        default:
            return state
    }
} 
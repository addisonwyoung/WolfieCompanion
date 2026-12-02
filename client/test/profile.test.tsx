import { chooseOption } from './customCombobox'
import userEvent from '@testing-library/user-event'
import './academicDialogSupport'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import Profile from '../src/Profile'
import { normalizeProfile } from '../src/account'
import type { StudentProfile } from '../src/account'
const profile:StudentProfile={id:'a',name:'Student',major:null,year:null,interests:[],residence_status:null,is_private:false,avatar_path:null}
test('profile validates, normalizes all fields and retains draft on failure then saves',async()=>{
 const save=vi.fn().mockRejectedValueOnce(new Error('Offline; retry')).mockResolvedValue(undefined)
 render(<Profile profile={profile} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}))
 fireEvent.change(screen.getByLabelText('Name'),{target:{value:' '}});fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 expect(screen.getByRole('alert')).toHaveTextContent('Enter a name');expect(save).not.toHaveBeenCalled()
 fireEvent.change(screen.getByLabelText('Name'),{target:{value:' Ada '}})
 fireEvent.change(screen.getByLabelText('Major (optional)'),{target:{value:' Math '}})
 await chooseOption(screen.getByRole('combobox',{name:'Year of study (optional)'}),'Graduate')
 await chooseOption(screen.getByRole('combobox',{name:'Residence status (optional)'}),'Commuter')
 fireEvent.click(screen.getByRole('tab',{name:'Interests'}));fireEvent.change(screen.getByLabelText('Interests (optional)'),{target:{value:'hiking'}})
 fireEvent.click(screen.getByRole('button',{name:'Hiking',exact:true}))
 fireEvent.change(screen.getByLabelText('Interests (optional)'),{target:{value:'music'}})
 fireEvent.click(screen.getByRole('button',{name:'Listening to Music',exact:true}))
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Offline'))
 expect(screen.getByLabelText('Name')).toHaveValue(' Ada ')
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 await waitFor(()=>expect(screen.getByRole('button',{name:'Edit profile'})).toBeInTheDocument())
 expect(save).toHaveBeenLastCalledWith(expect.objectContaining({name:'Ada',major:'Math',year:'Graduate',residence_status:'commuter',interests:['Hiking','Listening to Music']}),expect.anything())
})
test('cancel preserves profile and invalid pictures never save',()=>{
 render(<Profile profile={profile} onSave={vi.fn()}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}))
 fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Different'}})
 fireEvent.change(screen.getByLabelText('Profile picture (optional)'),{target:{files:[new File(['bad'],'bad.gif',{type:'image/gif'})]}})
 expect(screen.getByRole('alert')).toHaveTextContent('PNG or JPEG')
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));fireEvent.click(screen.getByRole('button',{name:'Discard changes'}));fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));expect(screen.getByLabelText('Name')).toHaveValue('Student')
})
test('profile bounds optional values and interests are authoritative client validation',()=>{
 expect(normalizeProfile({...profile,major:' '}).major).toBeNull()
 expect(normalizeProfile({...profile,interests:[' Hiking ','hiking','Music']}).interests).toEqual(['hiking','Music'])
 for(const next of [{...profile,year:'Unknown'},{...profile,major:'a'.repeat(121)},{...profile,interests:Array.from({length:21},(_,i)=>String(i))}]) expect(()=>normalizeProfile(next)).toThrow()
})
test('pending profile save disables editing and duplicate submission',async()=>{
 let resolve!:()=>void;const save=vi.fn(()=>new Promise<void>(r=>{resolve=r}))
 render(<Profile profile={profile} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 expect(screen.getByRole('button',{name:'Saving…'})).toBeDisabled();expect(screen.getByLabelText('Name')).toBeDisabled();expect(save).toHaveBeenCalledTimes(1)
 resolve();await screen.findByRole('button',{name:'Edit profile'})
})

test('sharing choices default private, cancel discards them and failed save retains toggles', async () => {
 const save=vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(undefined)
 const {rerender}=render(<Profile profile={{...profile,year:'Graduate',interests:['Listening to Music']}} onSave={save}/> )
 fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}))
 const year=screen.getByRole('switch',{name:'Share my year of study with classmates'})
 expect(year).not.toBeChecked()
 expect(screen.getAllByRole('switch')).toHaveLength(6)
 fireEvent.click(year);fireEvent.click(screen.getByRole('button',{name:'Cancel'}));fireEvent.click(screen.getByRole('button',{name:'Discard changes'}))
 fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}))
 expect(screen.getByRole('switch',{name:/year of study/})).not.toBeChecked()
 fireEvent.click(screen.getByRole('switch',{name:/interests/}))
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Offline'))
 expect(screen.getByRole('switch',{name:/interests/})).toBeChecked()
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 await screen.findByRole('button',{name:'Edit profile'})
 const saved=save.mock.calls[1][0]
 expect(saved).toMatchObject({major:null,share_year:false,share_interests:true,share_residence_status:false,share_avatar:false,year:'Graduate',interests:['Listening to Music']})
 rerender(<Profile profile={saved} onSave={save}/> )
 fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}))
 expect(screen.getByRole('switch',{name:/interests/})).toBeChecked()
 fireEvent.click(screen.getByRole('switch',{name:/interests/}))
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}))
 await screen.findByRole('button',{name:'Edit profile'})
 expect(save.mock.calls[2][0]).toMatchObject({share_interests:false,interests:['Listening to Music']})
})

test('canonical mutual DM choices and independent group consent retain failed drafts and saved values',async()=>{
 const save=vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(undefined)
 const {rerender}=render(<Profile profile={{...profile,allow_new_dms:false}} onSave={save}/> )
 expect(normalizeProfile({...profile,allow_new_dms:false}).dm_permission).toBe('eligible_students')
 fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}))
 const preference=()=>screen.getByRole('combobox',{name:'Direct messaging'})
 expect(preference()).toHaveTextContent('Eligible students')
 const user=userEvent.setup();await user.click(preference());expect(screen.getAllByRole('option')).toHaveLength(3);for(const name of ['Eligible students','Friends only','No one'])expect(screen.getByRole('option',{name,exact:true})).toBeVisible();await user.keyboard('{Escape}')
 await chooseOption(preference(),'Friends only');fireEvent.click(screen.getByRole('button',{name:'Cancel'}));fireEvent.click(screen.getByRole('button',{name:'Discard changes'}))
 fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}));expect(preference()).toHaveTextContent('Eligible students')
 await chooseOption(preference(),'No one')
 const consent=()=>screen.getByRole('switch',{name:'Allow group additions'})
 expect(consent()).toBeChecked();fireEvent.click(consent())
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}));await screen.findByRole('alert');expect(preference()).toHaveTextContent('No one');expect(consent()).not.toBeChecked()
 fireEvent.click(screen.getByRole('button',{name:'Save changes',exact:true}));await screen.findByRole('button',{name:'Edit profile'})
 const saved=save.mock.calls[1][0];expect(saved).toMatchObject({dm_permission:'no_one',allow_group_additions:false})
 rerender(<Profile profile={saved} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}));expect(preference()).toHaveTextContent('No one');expect(consent()).not.toBeChecked()
})

test('summary uses plain text interests and omits missing optional labels',()=>{
 const {container}=render(<Profile profile={{...profile,interests:['Baking','Reading']}} onSave={vi.fn()}/>)
 expect(screen.getByText('Baking · Reading')).toBeInTheDocument()
 expect(container.querySelector('.profile-summary-interests .tags')).toBeNull()
 expect(screen.queryByText('Not set')).not.toBeInTheDocument()
 expect(screen.queryByText(/A little about you/)).not.toBeInTheDocument()
})

test('one editing session preserves drafts across keyboard tabs, with no automatic saving',async()=>{
 const save=vi.fn();render(<Profile profile={profile} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}))
 fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Draft name'}})
 fireEvent.keyDown(screen.getByRole('tab',{name:'About me'}),{key:'ArrowRight'})
 expect(screen.getByRole('tab',{name:'Interests'})).toHaveAttribute('aria-selected','true')
 fireEvent.change(screen.getByLabelText('Interests (optional)'),{target:{value:'hiking'}});fireEvent.click(screen.getByRole('button',{name:'Hiking',exact:true}))
 fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}));fireEvent.click(screen.getByRole('switch',{name:'Private Mode'}))
 fireEvent.click(screen.getByRole('tab',{name:'About me'}));expect(screen.getByLabelText('Name')).toHaveValue('Draft name');expect(save).not.toHaveBeenCalled()
 fireEvent.keyDown(screen.getByRole('dialog'),{key:'Escape'});expect(screen.getByRole('alertdialog')).toHaveTextContent('Discard unsaved changes?')
 fireEvent.click(screen.getByRole('button',{name:'Keep editing'}));expect(screen.getByLabelText('Name')).toHaveValue('Draft name')
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));fireEvent.click(screen.getByRole('button',{name:'Discard changes'}));await waitFor(()=>expect(screen.getByRole('button',{name:'Edit profile'})).toHaveFocus());expect(save).not.toHaveBeenCalled()
})

test('interest maximum, search, removal and reselection keep a coherent five-item draft',()=>{
 const save=vi.fn();render(<Profile profile={{...profile,interests:['Baking','Movies','Reading','Crafting','Hiking']}} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('tab',{name:'Interests'}))
 const search=screen.getByLabelText('Interests (optional)');fireEvent.change(search,{target:{value:'running'}})
 expect(screen.getByRole('button',{name:'Running',exact:true})).toBeDisabled()
 fireEvent.click(screen.getByRole('button',{name:'Remove Reading interest'}));expect(screen.getByRole('button',{name:'Running',exact:true})).toBeEnabled();fireEvent.click(screen.getByRole('button',{name:'Running',exact:true}))
 fireEvent.change(search,{target:{value:'zzzz'}});expect(screen.getByText(/No listed interests match/)).toBeInTheDocument();expect(screen.getByText('5/5 selected')).toBeInTheDocument();expect(save).not.toHaveBeenCalled()
})

test('validation selects the tab containing an invalid field instead of hiding the error',async()=>{
 const save=vi.fn();render(<Profile profile={profile} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.change(screen.getByLabelText('Name'),{target:{value:' '}});fireEvent.click(screen.getByRole('tab',{name:'Privacy & messaging'}));fireEvent.click(screen.getByRole('button',{name:'Save changes'}))
 expect(screen.getByRole('tab',{name:'About me'})).toHaveAttribute('aria-selected','true');await waitFor(()=>expect(screen.getByLabelText('Name')).toHaveFocus());expect(save).not.toHaveBeenCalled()
})

test('image drafts survive tabs and failed saves and pass the existing image change separately',async()=>{
 const revoke=vi.fn();vi.stubGlobal('URL',{createObjectURL:vi.fn(()=> 'blob:preview'),revokeObjectURL:revoke})
 const save=vi.fn().mockRejectedValueOnce(Error('Upload offline')).mockResolvedValue(undefined)
 render(<Profile profile={profile} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}))
 const file=new File(['png data'],'avatar.png',{type:'image/png'});fireEvent.change(screen.getByLabelText('Profile picture (optional)'),{target:{files:[file]}})
 fireEvent.click(screen.getByRole('tab',{name:'Interests'}));fireEvent.click(screen.getByRole('tab',{name:'About me'}));fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await screen.findByText('Upload offline')
 expect(save).toHaveBeenLastCalledWith(expect.objectContaining({id:'a'}),{file,remove:false});fireEvent.click(screen.getByRole('button',{name:'Remove profile picture'}));fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await waitFor(()=>expect(save).toHaveBeenLastCalledWith(expect.anything(),{file:undefined,remove:true}));await screen.findByRole('button',{name:'Edit profile'})
})

test('pending saves cannot be dismissed or submitted again through other tabs',async()=>{
 let finish!:()=>void;const save=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve}));render(<Profile profile={profile} onSave={save}/>);fireEvent.click(screen.getByRole('button',{name:'Edit profile'}));fireEvent.click(screen.getByRole('button',{name:'Save changes'}));fireEvent.keyDown(screen.getByRole('dialog'),{key:'Escape'});expect(screen.getByRole('dialog')).toBeInTheDocument();expect(screen.getByRole('tab',{name:'Interests'})).toBeDisabled();fireEvent.submit(document.querySelector('form')!);expect(save).toHaveBeenCalledTimes(1);await act(async()=>finish())
})
